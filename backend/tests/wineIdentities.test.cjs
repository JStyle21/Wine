const test=require('node:test'),assert=require('node:assert/strict');
const {compareOffers}=require('../dist/utils/projectComparison');
const {bottleIdentity}=require('../dist/utils/bottleIdentity');
const {wineNameKey,wineProfileId}=require('../dist/utils/wineIdentities');
const profile={_id:'shared',name:'Estate Merlot',aliases:['Estate Merlot','יקב אחוזה מרלו'],aliasKeys:['Estate Merlot','יקב אחוזה מרלו'].map(wineNameKey),wineType:'Red',style:'Still'};
const offer=(extra={})=>({id:'offer',name:'יקב אחוזה מרלו',description:'יין אדום יבש',type:'Wine',wineType:'Red',...extra});
test('wine identity connects translated names, all vintage records and partial stock without copying flags',()=>{
 const records=[{_id:'old',name:'Estate Merlot 2023',wineIdentityId:'shared',type:'Wine',wineType:'Red',vintageYear:2023,bought:true,liked:true,reviewed:true,pickupStatus:true},
 {_id:'current',name:'Estate Merlot 2025',wineIdentityId:'shared',type:'Wine',wineType:'Red',vintageYear:2025,bought:true,stock:1,pickupStatus:true},
 {_id:'pending',name:'Estate Merlot 2025',wineIdentityId:'shared',type:'Wine',wineType:'Red',vintageYear:2025,bought:true,stock:8,pickupStatus:false}];
 const before=JSON.stringify(records),row=compareOffers([offer()],records,[profile])[0];
 assert.equal(row.kind,'exact');assert.equal(row.liked,true);assert.equal(row.matches.length,3);assert.equal(row.stockSummary.units,1);assert.equal(row.stockSummary.unknownCount,1);
 const history=row.history.find(p=>p.vintageYear===2023);assert.ok(history.liked&&history.reviewed);
 assert.equal(row.history.find(p=>p.vintageYear===2025).liked,false);
 const known=compareOffers([offer({vintageYear:2025})],records,[profile])[0];assert.equal(known.stockSummary.units,1);assert.equal(known.stockSummary.unknownCount,0);assert.equal(known.history.find(p=>p.vintageYear===2025).reviewed,false);
 assert.equal(JSON.stringify(records),before);
});
test('incompatible colors or types cannot confirm an identity alias',()=>{
 const records=[{_id:'p',name:'Estate Merlot',wineIdentityId:'shared',type:'Wine',wineType:'Red',liked:true}];
 assert.notEqual(compareOffers([offer({wineType:'White',description:'יין לבן יבש'})],records,[profile])[0].kind,'exact');
 assert.notEqual(compareOffers([offer({type:'Whisky'})],records,[profile])[0].kind,'exact');
 assert.notEqual(wineProfileId('owner-a','estate'),wineProfileId('owner-b','estate'));
});
test('historical dessert-wine wording cannot turn dry Amarone into dessert wine',()=>{
 const identity=bottleIdentity({name:'אמרונה דלה ואלפוליצלה',description:'נולד כגרסה היבשה של יין קינוח מתוק. התוצאה יין אדום יבש.'});
 assert.equal(identity.style,'Still');assert.equal(identity.color,'Red');
 assert.equal(bottleIdentity({name:'Estate',wineType:'Dessert',description:'יין קינוח'}).style,'Dessert');
});

test('wine family endpoint denies foreign records and bounds the owner-scoped family lookup',async()=>{
 const Product=require('../dist/models/Product').default,{getProductFamily}=require('../dist/controllers/productController');
 const WineIdentity=require('../dist/models/WineIdentity').default;
 const previous={findOne:Product.findOne,aggregate:Product.aggregate,wineFind:WineIdentity.find};let lookup,pipeline,result,status;
 const owner='6ade9fc4acfada866aeaabef',id='6adea576e5ed20cd8db638eb';
 const res={status(n){status=n;return this},json(v){result=v;return this}};
 try{
  WineIdentity.find=q=>{assert.equal(q.user,owner);return {select:()=>({lean:async()=>[{_id:'owned-wine',name:'Estate',aliases:['Estate']}]})}};
  Product.findOne=q=>{lookup=q;return {select:()=>({lean:async()=>null})}};
  await getProductFamily({params:{id},userId:owner},res,e=>{throw e});assert.equal(status,404);assert.equal(lookup.user,owner);
  Product.findOne=()=>({select:()=>({lean:async()=>({_id:id,wineIdentityId:'owned-wine'})})});
  Product.aggregate=async stages=>{pipeline=stages;return [{_id:id,wineIdentityId:'owned-wine'}]};
  await getProductFamily({params:{id},userId:owner},res,e=>{throw e});
  assert.equal(String(pipeline[0].$match.user),owner);assert.equal(pipeline[0].$match.wineIdentityId,'owned-wine');assert.ok(pipeline.some(stage=>stage.$limit===20001));assert.equal(result.products.length,1);
 }finally{Product.findOne=previous.findOne;Product.aggregate=previous.aggregate;WineIdentity.find=previous.wineFind}
});

test('ambiguous identity aliases across countries require review and never aggregate favorites or stock',()=>{
 const other={...profile,_id:'foreign-estate',country:'France'},italy={...profile,country:'Italy'};
 const products=[{_id:'one',name:'Estate Merlot',wineIdentityId:'shared',type:'Wine',wineType:'Red',liked:true,stock:2},{_id:'two',name:'Estate Merlot',wineIdentityId:'foreign-estate',type:'Wine',wineType:'Red',stock:3}];
 const row=compareOffers([offer()],products,[italy,other])[0];assert.equal(row.kind,'possible');assert.equal(row.liked,false);assert.equal(row.stockSummary.units,null);assert.ok(row.matches.every(m=>!m.exact));
});
