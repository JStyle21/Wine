const test=require('node:test'),assert=require('assert/strict'),jwt=require('jsonwebtoken');
const User=require('../dist/models/User').default;
const {login,getMe}=require('../dist/controllers/authController');
const original={findOne:User.findOne,findById:User.findById,secret:process.env.JWT_SECRET};
const id='507f1f77bcf86cd799439011';
const response=()=>({statusCode:200,headers:{},status(n){this.statusCode=n;return this;},set(k,v){this.headers[k]=v;return this;},json(x){this.body=x;return this;}});
test.afterEach(()=>{User.findOne=original.findOne;User.findById=original.findById;if(original.secret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=original.secret;});
test('login and valid session upgrades issue persistent tokens with the existing revocation version',async()=>{
 process.env.JWT_SECRET='unit-test-persistent-sessions-only';
 const user={_id:id,username:'admin',sessionVersion:3,comparePassword:async()=>true,toObject:()=>({_id:id,username:'admin',sessionVersion:3})};
 User.findOne=async()=>user;let res=response();await login({body:{username:'admin',password:'test'}},res,e=>{throw e;});
 let claims=jwt.verify(res.body.token,process.env.JWT_SECRET,{clockTimestamp:Math.floor(Date.now()/1000)+365*86400});assert.equal(claims.exp,undefined);assert.equal(claims.sessionVersion,3);
 User.findById=()=>({select:async()=>user});res=response();await getMe({userId:id,sessionVersion:3},res,e=>{throw e;});claims=jwt.verify(res.body.token,process.env.JWT_SECRET);assert.equal(claims.exp,undefined);assert.equal(claims.sessionVersion,3);assert.equal(res.headers['Cache-Control'],'no-store');
 res=response();await getMe({userId:id,sessionVersion:2},res,e=>{throw e;});assert.equal(res.statusCode,401);assert.equal(res.body.token,undefined);
});
