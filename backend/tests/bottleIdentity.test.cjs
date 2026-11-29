const test = require('node:test');
const assert = require('node:assert/strict');
const { bottleIdentity, compatibleBottles } = require('../dist/utils/bottleIdentity');

test('identity uses explicit types/colors first, then clear source descriptions and grape names', () => {
  assert.equal(bottleIdentity({ name: 'מדליונה שרדונה', description: 'יין לבן יבש' }).color, 'White');
  assert.equal(bottleIdentity({ name: 'מדליונה פרימיטיבו' }).color, 'Red');
  assert.equal(bottleIdentity({ name: 'פרימיטיבו רוזאטו' }).color, 'Rosé');
  assert.equal(bottleIdentity({ name: 'Estate', type: 'Wine', wineType: 'White', grapeType: ['Merlot'] }).color, 'White');
  assert.equal(bottleIdentity({ name: 'Single Malt Wine Finish' }).type, 'Whisky');
  assert.equal(bottleIdentity({ name: 'Estate', description: 'יין ללא אלכוהול' }).type, 'Other');
  assert.equal(bottleIdentity({ name: 'Something unidentified' }).type, undefined);
});

test('red, white, rose, spirits and alcohol-free identities cannot cross-match', () => {
  const white = bottleIdentity({ name: 'שרדונה' });
  assert.equal(compatibleBottles(white, bottleIdentity({ name: 'פרימיטיבו' })), false);
  assert.equal(compatibleBottles(white, bottleIdentity({ name: 'רוזאטו' })), false);
  assert.equal(compatibleBottles(white, bottleIdentity({ name: 'Whisky Chardonnay finish' })), false);
  assert.equal(compatibleBottles(white, bottleIdentity({ name: 'Chardonnay alcohol-free' })), false);
  assert.equal(compatibleBottles(white, bottleIdentity({ name: 'מדליונה שרדונה' })), true);
  assert.equal(compatibleBottles(bottleIdentity({ type: 'Wine', wineType: 'Sparkling' }), bottleIdentity({ type: 'Wine', description: 'יין לבן יבש' })), false);
});

test('explicit orange wine type is a wine color that cannot match white or red', () => {
  const orange = bottleIdentity({ name: 'כרם ברק, פט נט כתום #2 2022', wineType: 'Orange' });
  assert.equal(orange.type, 'Wine');
  assert.equal(orange.color, 'Orange');
  assert.equal(compatibleBottles(orange, bottleIdentity({ name: 'שרדונה' })), false);
  assert.equal(compatibleBottles(orange, bottleIdentity({ name: 'פרימיטיבו' })), false);
});
