const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../dist/models/User').default;
const { auth } = require('../dist/middleware/auth');
const { changePassword } = require('../dist/controllers/authController');
const { passwordChangeLimit } = require('../dist/middleware/passwordChangeLimit');
const originalFind = User.findById;
const originalUpdate = User.updateOne;
const originalCollectionUpdate = User.collection.updateOne;
const originalSecret = process.env.JWT_SECRET;
const secret = 'unit-test-only-auth-secret';
const id = '507f1f77bcf86cd799439011';
const response = () => ({ statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; }, set(key,value) { this.headers[key]=value; return this; } });
test.afterEach(() => { User.findById=originalFind; User.updateOne=originalUpdate; User.collection.updateOne=originalCollectionUpdate; if(originalSecret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=originalSecret; });

test('legacy sessions work until the password changes; stale versions and deleted users are denied', async () => {
  process.env.JWT_SECRET=secret;
  let record={ sessionVersion:0 };
  User.findById=()=>({select:()=>({lean:async()=>record})});
  const token=jwt.sign({userId:id},secret);
  let next=0;
  let res=response();
  await auth({header:()=>`Bearer ${token}`},res,()=>next++);
  assert.equal(next,1);
  record={sessionVersion:1};
  res=response(); await auth({header:()=>`Bearer ${token}`},res,()=>next++);
  assert.equal(res.statusCode,401); assert.equal(next,1);
  const fresh=jwt.sign({userId:id,sessionVersion:1},secret);
  res=response(); await auth({header:()=>`Bearer ${fresh}`},res,()=>next++);
  assert.equal(next,2);
  record=null; res=response(); await auth({header:()=>`Bearer ${fresh}`},res,()=>next++);
  assert.equal(res.statusCode,401);
});
test('invalid credentials are denied while a database outage returns a retryable error', async () => {
  process.env.JWT_SECRET=secret;
  for(const payload of [{userId:'bad-id'},{userId:id,sessionVersion:-1},{userId:id,sessionVersion:'0'}]) {
    const res=response(); await auth({header:()=>`Bearer ${jwt.sign(payload,secret)}`},res,()=>assert.fail('Invalid claims accepted'));
    assert.equal(res.statusCode,401);
  }
  User.findById=()=>({select:()=>({lean:async()=>{throw Error('unavailable');}})});
  const res=response(); await auth({header:()=>`Bearer ${jwt.sign({userId:id},secret)}`},res,()=>assert.fail('Outage accepted'));
  assert.equal(res.statusCode,503);
});
test('password validation and incorrect current passwords leave credentials unchanged', async () => {
  let updates=0;
  User.findById=async()=>({_id:id,password:'stored-hash',comparePassword:async()=>false});
  User.updateOne=async()=>{updates++;return {modifiedCount:1};};
  for(const [body,code] of [
    [{currentPassword:'old',newPassword:'123456789',confirmPassword:'123456789'},'PASSWORD_INVALID'],
    [{currentPassword:'old',newPassword:'a'.repeat(73),confirmPassword:'a'.repeat(73)},'PASSWORD_TOO_LONG'],
    [{currentPassword:'old',newPassword:'א'.repeat(37),confirmPassword:'א'.repeat(37)},'PASSWORD_TOO_LONG'],
    [{currentPassword:'old',newPassword:'new-password-long',confirmPassword:'different'},'PASSWORD_MISMATCH'],
    [{currentPassword:'same-password-long',newPassword:'same-password-long',confirmPassword:'same-password-long'},'PASSWORD_UNCHANGED'],
    [{currentPassword:'wrong-password',newPassword:'new-password-long',confirmPassword:'new-password-long'},'CURRENT_PASSWORD_INCORRECT'],
  ]) { const res=response(); await changePassword({userId:id,body},res,error=>{throw error;}); assert.equal(res.statusCode,400); assert.equal(res.body.code,code); }
  assert.equal(updates,0);
});
test('changes only the authenticated account, hashes the password, revokes sessions and handles races', async () => {
  User.findById=async()=>({_id:id,password:'original-hash',comparePassword:async()=>true});
  let saved;
  let modifiedCount=1;
  User.updateOne=async(filter,update)=>{saved={filter,update};return {modifiedCount};};
  const body={currentPassword:'old-password-long',newPassword:'testpass10',confirmPassword:'testpass10',userId:'another-user'};
  let res=response(); await changePassword({userId:id,body},res,error=>{throw error;});
  assert.equal(res.statusCode,200);
  assert.deepEqual(saved.filter,{_id:id,password:'original-hash'});
  assert.deepEqual(saved.update.$inc,{sessionVersion:1});
  assert.notEqual(saved.update.$set.password,body.newPassword);
  assert.equal(await bcrypt.compare(body.newPassword,saved.update.$set.password),true);
  assert(!JSON.stringify(res.body).includes(body.newPassword));
  modifiedCount=0; res=response(); await changePassword({userId:id,body},res,error=>{throw error;});
  assert.equal(res.statusCode,409);
});
test('password attempts are limited per account with retry information', () => {
  let allowed=0;
  for(let i=0;i<5;i++) passwordChangeLimit({userId:'rate-test'},response(),()=>allowed++);
  const res=response();passwordChangeLimit({userId:'rate-test'},res,()=>allowed++);
  assert.equal(allowed,5);assert.equal(res.statusCode,429);assert(Number(res.headers['Retry-After'])>0);
  passwordChangeLimit({userId:'different-account'},response(),()=>allowed++);
  assert.equal(allowed,6);
});

test('a server reset increments the stored session version atomically even if its document is stale', async () => {
  const user = User.hydrate({ _id:id, username:'reset-test', password:'previous-hash', sessionVersion:0 });
  let storedVersion=1;
  User.collection.updateOne=async(filter,update)=>{
    assert.equal(update.$inc.sessionVersion,1);
    assert.equal(update.$set.sessionVersion,undefined);
    storedVersion+=update.$inc.sessionVersion;
    return {acknowledged:true,matchedCount:1,modifiedCount:1};
  };
  user.password='new-password-for-reset';
  await user.save();
  assert.equal(storedVersion,2);
});

test('account validation rejects nine characters and accepts exactly ten', async () => {
  await assert.rejects(new User({ username:'policy-test', password:'123456789' }).validate(), /password/);
  await new User({ username:'policy-test', password:'testpass10' }).validate();
});
