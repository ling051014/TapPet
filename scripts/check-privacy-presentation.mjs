import assert from 'node:assert/strict';
import {initialPrivacyPresentation,normalizePrivacyPresentation,allowsPrivacyInput,samePrivacyPresentation} from '../src/privacyPresentation.ts';
const normal=normalizePrivacyPresentation({blocked:false,closeEyes:false});
const waiting=normalizePrivacyPresentation({blocked:true,closeEyes:false});
const password=normalizePrivacyPresentation({blocked:true,closeEyes:true});
for(const kind of ['keyDown','keyUp','mouseDown','mouseUp','mouseMove','mouseWheel']){
  assert(allowsPrivacyInput(normal,kind),'安全焦點應恢復 '+kind);
  assert(!allowsPrivacyInput(waiting,kind),'未知焦點不得派送 '+kind);
}
assert(!allowsPrivacyInput(password,'keyDown')&&!allowsPrivacyInput(password,'keyUp'));
assert(!allowsPrivacyInput(waiting,'privacyTyping')&&!allowsPrivacyInput(normal,'privacyTyping'));
assert(allowsPrivacyInput(password,'privacyTyping'),'確定密碼保留匿名活動');
for(const state of [normal,waiting,password])assert(allowsPrivacyInput(state,'resetInputs'));
for(const invalid of [null,undefined,true,{}, {blocked:false,closeEyes:true}, {blocked:'false',closeEyes:false}])assert.deepEqual(normalizePrivacyPresentation(invalid),initialPrivacyPresentation);
assert(samePrivacyPresentation(waiting,{blocked:true,closeEyes:false}));
assert(!samePrivacyPresentation(waiting,password));
assert(!samePrivacyPresentation(waiting,normal));
console.log('防窺呈現：焦點未知、確認密碼、安全恢復、無效快照與匿名活動派送驗證通過');
