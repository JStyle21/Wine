const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../dist/models/Product').default;
const Images = require('../dist/models/StoredProductImage').default;
const { getProductImage, updateProduct, deleteProduct } = require('../dist/controllers/productController');
const id = '507f1f77bcf86cd799439011';
const owner = '507f191e810c19729de860ea';
const picture = 'data:image/png;base64,' + Buffer.from('original-image-bytes').toString('base64');
const original = { find: Product.findOne, update: Product.findOneAndUpdate, remove: Product.findOneAndDelete, image: Images.findOne, imageRemove: Images.deleteOne };
const query = value => ({ select() { return this; }, lean: async () => value });
const response = () => ({ statusCode: 200, status(code) { this.statusCode=code; return this; }, json(body) { this.body=body; return this; }, set() {}, vary() {}, type() { return this; }, send(body) { this.body=body; return this; } });
const next = error => { if (error) throw error; };
test.afterEach(() => { Product.findOne=original.find; Product.findOneAndUpdate=original.update; Product.findOneAndDelete=original.remove; Images.findOne=original.image; Images.deleteOne=original.imageRemove; });
test('stored originals require ownership; inline photos remain compatible', async () => {
 const seen=[];
 Product.findOne=filter=>{seen.push(filter);return query({_id:id,hasStoredPicture:true});};
 Images.findOne=filter=>{seen.push(filter);return query({picture});};
 let res=response();await getProductImage({params:{id},userId:owner,query:{size:'full'},headers:{}},res,next);
 assert.equal(res.statusCode,200);assert.deepEqual(res.body,Buffer.from('original-image-bytes'));assert.deepEqual(seen,[{_id:id,user:owner},{_id:id,user:owner}]);
 Product.findOne=()=>query({_id:id,picture,hasStoredPicture:true});Images.findOne=()=>{throw Error('Inline photo must take precedence');};
 res=response();await getProductImage({params:{id},userId:owner,query:{size:'full'},headers:{}},res,next);assert.deepEqual(res.body,Buffer.from('original-image-bytes'));
});
test('missing ownership or missing stored photo returns 404', async () => {
 Product.findOne=()=>query(null);Images.findOne=()=>{throw Error('Check product ownership first');};
 let res=response();await getProductImage({params:{id},userId:owner,query:{},headers:{}},res,next);assert.equal(res.statusCode,404);
 Product.findOne=()=>query({_id:id,hasStoredPicture:true});Images.findOne=()=>query(null);
 res=response();await getProductImage({params:{id},userId:owner,query:{},headers:{}},res,next);assert.equal(res.statusCode,404);
});
test('edits preserve stored images; removal clears the reference and owned image', async () => {
 const updates=[],removed=[];Product.findOne=()=>query({_id:id,hasStoredPicture:true});
 Product.findOneAndUpdate=(filter,update)=>{assert.deepEqual(filter,{_id:id,user:owner});updates.push(update);return Promise.resolve({_id:id,...update});};
 Images.deleteOne=async filter=>{removed.push(filter);return{deletedCount:1};};
 await updateProduct({params:{id},userId:owner,query:{},body:{name:'Renamed',stock:0,user:'attacker',hasStoredPicture:false,$set:{user:'attacker'}}},response(),next);
 assert.deepEqual(updates[0],{name:'Renamed',stock:0});assert.equal(removed.length,0);
 await updateProduct({params:{id},userId:owner,query:{},body:{picture:''}},response(),next);
 assert.deepEqual(updates[1],{picture:'',projectImageId:null,hasStoredPicture:false,storedPictureSignature:''});assert.deepEqual(removed,[{_id:id,user:owner}]);
});
test('deleting an owned product removes only its owned stored image', async () => {
 const removed=[];Product.findOneAndDelete=async filter=>{assert.deepEqual(filter,{_id:id,user:owner});return{_id:id};};Images.deleteOne=async filter=>{removed.push(filter);return{deletedCount:1};};
 await deleteProduct({params:{id},userId:owner},response(),next);assert.deepEqual(removed,[{_id:id,user:owner}]);
 Product.findOneAndDelete=async()=>null;const res=response();await deleteProduct({params:{id},userId:owner},res,next);assert.equal(res.statusCode,404);assert.equal(removed.length,1);
});
test('a full update response includes its stored original without changing the image', async () => {
 Product.findOne=()=>query({_id:id,hasStoredPicture:true});
 Product.findOneAndUpdate=()=>Promise.resolve({_id:id,hasStoredPicture:true,name:'Renamed'});
 Images.findOne=filter=>{assert.deepEqual(filter,{_id:id,user:owner});return query({picture});};
 Images.deleteOne=()=>{throw Error('A name edit must preserve the image');};
 const res=response();await updateProduct({params:{id},userId:owner,query:{},body:{name:'Renamed'}},res,next);assert.equal(res.body.picture,picture);
});
test('pending-order status edits preserve supported dotted metadata fields', async () => {
 Product.findOne=()=>query({_id:id});
 const body={'importMetadata.orderStatus':'הגיע לישראל','importMetadata.orderStatusUpdatedAt':'2026-11-13T00:00:00.000Z','importMetadata.orderStatusSource':'manual'};
 Product.findOneAndUpdate=(filter,update)=>{assert.deepEqual(filter,{_id:id,user:owner});assert.deepEqual(update,body);return Promise.resolve({_id:id});};
 await updateProduct({params:{id},userId:owner,query:{},body},response(),next);
});
