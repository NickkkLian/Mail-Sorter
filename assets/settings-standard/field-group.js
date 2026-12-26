/* Optional app-owned fields: independent drafts, fresh per-field merge, no secret prefill. */
window.SuiteFieldGroup = function({id,slot,fields,raw=false,afterSave=()=>{},removePrompt,removeLabel}){
  const C=window.HubSettingsContract,values={},dirty=new Set();let baseline=null,review=false,status='',busy=false,invalid=false,container;
  const tr=(en,zh)=>window.settingsAdapter.language()==='zh'?zh:en;
  const read=()=>raw?{[fields[0].key]:C.rawRead(localStorage,slot)||''}:C.object(C.rawRead(localStorage,slot));
  function reload(){try{baseline=read();invalid=false;}catch{invalid=true;baseline=baseline||{};status=tr('Saved settings need repair. Nothing was overwritten.','已保存的设置需要修复；没有覆盖任何内容。');return;}dirty.clear();review=false;for(const f of fields)values[f.key]=f.secret?'':baseline[f.key]??f.default??'';}
  function refresh(){if(!dirty.size)reload();else{try{const latest=read();if([...dirty].some(k=>JSON.stringify(latest[k])!==JSON.stringify(baseline[k])))review=true;}catch{invalid=true;status=tr('Saved settings need repair. Nothing was overwritten.','已保存的设置需要修复；没有覆盖任何内容。');}}render();}
  // A group of switches saves each one at once; a form with anything to type keeps one Save and one Cancel.
  const instant=fields.every(f=>f.type==='checkbox');
  async function run(action){
    if(action==='remove'&&!await SuiteSettings.confirm(removePrompt?.en||'Remove the separate website rebuild token? This does not revoke it.',removePrompt?.zh||'移除独立的网站重建令牌？这不会撤销令牌。','Remove','移除'))return;
    busy=true;status='';render();
    try{
      const operation=()=>{const current=read(),edited=action==='remove'?[fields.find(f=>f.secret).key]:[...dirty];if(review||edited.some(k=>JSON.stringify(current[k])!==JSON.stringify(baseline[k])))throw new C.SettingsError('conflict');const next={...current};for(const key of edited)next[key]=action==='remove'?'':values[key];const stored=raw?String(next[fields[0].key]):JSON.stringify(next);try{localStorage.setItem(slot,stored);}catch{throw new C.SettingsError('storage');}if(C.rawRead(localStorage,slot)!==stored)throw new C.SettingsError('readback');};
      if(navigator.locks)await navigator.locks.request('pha-settings:'+slot,operation);else operation();reload();afterSave();status=instant?'':tr('Saved','已保存');
    }catch(e){
      if(instant){reload();status=e.code==='conflict'?tr('Changed on another page. This is the saved value.','另一个页面改过了，这里是已保存的值。'):tr('Not saved. Switched back.','没有保存，开关已退回。');}
      else{review=e.code==='conflict';status=tr(review?'Changed elsewhere; review before saving.':"Couldn't save. Your entry is still here.",review?'已在其他页面更改；保存前请检查。':'保存失败，输入仍保留。');}
    }finally{busy=false;render();}
  }
  function render(){if(!container)return;
    if(!container.dataset.group){container.dataset.group=id;
      for(const f of fields){
        const label=document.createElement('label'),input=document.createElement('input');input.id=id+'-'+f.key;input.type=f.secret?'password':f.type||'text';input.autocomplete='off';input.spellcheck=false;label.htmlFor=input.id;
        if(input.type==='checkbox'){input.setAttribute('role','switch');const row=document.createElement('div');row.className='suite-row';row.append(label,input);container.append(row);}else container.append(label,input);
        const edit=()=>{values[f.key]=input.type==='checkbox'?input.checked:f.secret?input.value.trim():input.value;if(f.secret?!input.value.trim():JSON.stringify(values[f.key])===JSON.stringify(baseline[f.key]??f.default??''))dirty.delete(f.key);else dirty.add(f.key);status='';if(instant&&dirty.size&&!busy)void run('save');else render();};
        input.oninput=edit;
        if(f.secret){const show=document.createElement('button');show.type='button';show.dataset.show=f.key;show.onclick=()=>{input.type=input.type==='password'?'text':'password';show.textContent=tr(input.type==='text'?'Hide':'Show',input.type==='text'?'隐藏':'显示');};container.append(show);}
      }
      const bar=document.createElement('div');bar.className='suite-actions';container.append(bar);
      for(const action of ['save','cancel','review',...(fields.some(f=>f.secret)?['remove']:[])]){const button=document.createElement('button');button.type='button';button.dataset.action=action;button.onclick=()=>{if(action==='cancel'){status='';reload();return render();}if(action==='review'){baseline=read();review=false;return render();}return run(action);};bar.append(button);}
      const p=document.createElement('p');p.setAttribute('role','status');container.append(p);
    }
    for(const f of fields){const input=container.querySelector('#'+id+'-'+f.key);container.querySelector('label[for="'+input.id+'"]').textContent=tr(f.en,f.zh)+(f.secret?tr(baseline[f.key]?' — Set; leave blank to keep':' — Missing',baseline[f.key]?' — 已设置；留空保留':' — 未设置'):'');if(input.type==='checkbox')input.checked=!!values[f.key];else if(document.activeElement!==input)input.value=String(values[f.key]);input.disabled=busy||invalid;if(busy)input.setAttribute('aria-busy','true');else input.removeAttribute('aria-busy');const show=container.querySelector('[data-show="'+f.key+'"]');if(show)show.textContent=tr(input.type==='text'?'Hide':'Show',input.type==='text'?'隐藏':'显示');}
    for(const [action,en,zh]of [['save','Save','保存'],['cancel','Cancel','取消'],['review','Review saved value / keep editing','检查已保存的值 / 继续编辑'],['remove','Remove website token','移除网站令牌']]){const b=container.querySelector('[data-action="'+action+'"]');if(b){b.textContent=action==='remove'&&removeLabel?tr(removeLabel.en,removeLabel.zh):tr(en,zh);b.disabled=busy||invalid||action==='save'&&(!dirty.size||review);b.hidden=action==='review'?!review:action==='remove'?!baseline?.[fields.find(f=>f.secret).key]:instant||!dirty.size;}}
    const bar=container.querySelector('.suite-actions');bar.hidden=![...bar.children].some(b=>!b.hidden);
    container.querySelector('[role=status]').textContent=status||(dirty.size&&!instant?tr('Unsaved changes','有未保存更改'):'');
  }
  return {mount(el){container=el;if(!baseline)reload();render();},refresh,dirty:()=>dirty.size>0,discard(){status='';reload();render();}};
};
