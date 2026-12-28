// A box for a whole number. A box of type=number drops a typed comma without a word ("12,5" arrives as 125), so this is a text
// box that reads digits only. Any other text goes on as it was typed: the settings check refuses it, so nothing is saved from
// it, and it stays in the box, with a word under it, until it is corrected.
let pressed=false;   // the word moves what stands below it: it waits until a press is over, or the press would miss its target
for(const [event,down] of [['pointerdown',true],['pointerup',false],['pointercancel',false]])globalThis.addEventListener?.(event,()=>{pressed=down;},true);
export function wholeNumber(input,value,words,change){
  let note=null,unclear=false;
  const read=()=>{const text=input.value.trim();return /^\d{1,15}$/.test(text)?Number(text):text;};
  const say=()=>{
    if(!unclear||note||!input.isConnected)return;
    note=input.ownerDocument.createElement('small');note.className='number-note';note.setAttribute('role','alert');note.textContent=words;input.closest('label').after(note);
  };
  input.type='text';input.inputMode='numeric';input.autocomplete='off';input.value=value;
  input.addEventListener('input',()=>{unclear=false;note?.remove();note=null;input.removeAttribute('aria-invalid');change(read());});
  input.addEventListener('change',()=>{
    const got=read();change(got);unclear=typeof got==='string'&&got!=='';
    if(!unclear)return;
    input.setAttribute('aria-invalid','true');
    if(pressed)globalThis.addEventListener('pointerup',()=>setTimeout(say),{once:true});else say();
  });
  return input;
}
