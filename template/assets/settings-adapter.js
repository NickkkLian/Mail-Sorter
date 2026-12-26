/* Headersort: repository-managed mail and backend-only AI; no browser Anthropic credential. */
(() => {
  const C=HubSettingsContract,R=HubSettingsRuntime,H=SuiteSettingsHelpers,kit=H.kitPreferences('Mail-Sorter');
  let drawnFrom='';document.addEventListener('headersort-data',()=>{if(drawnFrom&&document.querySelector('#suite-settings')?.open&&!mailCleanupDirty&&!saving.size&&JSON.stringify(CONF)!==drawnFrom)queueMicrotask(()=>SuiteSettings.refresh());});
  const gear=document.getElementById('nl-settings-button'),saving=new Set(),dirtySwitch=(key,on)=>saving[on?'add':'delete'](key);
  // A switch flipped while the page still reads or saves waits for that, then saves once.
  const whenIdle=run=>{let waiting=false;return async()=>{if(waiting)return;waiting=true;try{while(R.pending)await new Promise(next=>setTimeout(next,60));await run();}finally{waiting=false;}};};
  const adapter=window.settingsAdapter={
    ...kit,resetDescription:{en:' and reset the palette and single-key shortcuts',zh:'并恢复配色与单键快捷键'},app:'Mail-Sorter',appSection:{en:"Sorting",zh:"整理"},demo:DEMO,connectionSlot:'mail_connection',
    routing:'Mail results, sorting settings, Done requests, cleanup choices and Undo records stay in your private repository.',
    language:()=>lang,setLanguage(value){if(value!==lang){lang=value;applyStatic();render();}H.gear(gear,T('设置','Settings'));},
    connection:()=>({...mailConnection}),unsaved:()=>mailCleanupDirty||saving.size>0,
    settingsDirty:()=>kit.settingsDirty()||mailCleanupDirty,
    discardSettings(){kit.discardSettings();if(mailCleanupDirty)void HeadersortBoard.discardCleanupDraft?.();for(const status of document.querySelectorAll('#suite-settings .row-status'))status.textContent='';},
    adopt(next){if(R.sameConnection(mailConnection,next))return;mailConnection={...next};MAIL=null;CONF=null;SHA_CONF=null;BASE_CONF=null;LOADED=false;LOAD_ERROR=null;render();},
    async reload(){if(DEMO)return;if(!C.complete(mailConnection))throw new C.SettingsError('required');if(!await loadAll())throw new C.SettingsError('storage');},
    refreshAI(){},
    aiNotice:{en:'Mail sorting runs on a schedule in your data repository. Its Anthropic and Gmail credentials belong in repository Actions secrets. This browser stores no AI key and cannot test or replace those credentials.',zh:'AI 分类在数据仓库的定时后台运行。Anthropic 与 Gmail 凭据由仓库 Actions Secrets 管理；此浏览器不保存 AI 密钥，也不能测试或替换后台凭据。'},
    dataMode:'repository',
    backupHelp:{en:'Mail, sorting settings, cleanup choices and Undo records stay in your private data repository. This digest is not a complete mailbox backup. Review cleanup on Today and find Undo in Changes. Reset only changes this app’s palette and single-key shortcuts.',zh:'邮件、分类配置、清理审核、批准与撤销记录由私有数据仓库管理。摘要不是完整邮箱备份。在「今天」确认清理，到「改动」撤销。重置仅恢复此应用的配色与单键快捷键。'},
    appControls(container,settings){
      // Opened while the page was still reading, or before a newer file arrived: draw again from what is there now.
      drawnFrom=JSON.stringify(CONF);
      // One setting, one row. A switch saves at once; while a save runs it is busy, and if it fails it goes back and says so in its row.
      const row=(id,holder)=>{
        let box=container.querySelector('#'+holder);if(box)return box;
        box=document.createElement('div');box.id=holder;box.className='suite-row';
        const label=document.createElement('label'),input=document.createElement('input'),help=document.createElement('p'),status=document.createElement('p');
        input.type='checkbox';input.id=id;input.setAttribute('role','switch');label.htmlFor=id;help.className='hint';status.className='row-status';status.setAttribute('role','status');
        box.append(label,input,help,status);container.append(box);return box;
      };
      const wire=(box,key,on,write,message,allowed)=>{
        const input=box.querySelector('input'),status=box.querySelector('.row-status');
        const say=text=>{status.textContent=text;};
        input.onchange=()=>{
          if(input.dataset.saving)return;const next=input.checked;input.dataset.saving='true';input.setAttribute('aria-busy','true');input.disabled=true;say('');
          whenIdle(async()=>{
            if(!allowed()||mailCleanupDirty||!CONF){input.checked=on();say(T('请先保存或取消下面改过的清理规则。','Save or cancel the changed cleanup rules first.'));return;}
            const before=CONF[key],was=on();dirtySwitch(key,true);
            try{await R.track(async()=>{if(was!==input._base)throw new C.SettingsError('conflict');CONF={...CONF,[key]:next};await write(message);render();});say(T('已保存','Saved'));}
            catch{
              // What the file holds decides what the row says: a write without an answer may have arrived.
              const read=await HeadersortBoard.abandon([key],{[key]:before});
              say(!read?T('没能确认是否保存。请刷新查看。','Not confirmed. Reload to see what is saved.'):on()===next?T('已保存','Saved'):T('没有保存，开关已退回。请刷新后再试。','Not saved, switched back. Reload and try again.'));
            }
            finally{dirtySwitch(key,false);}
          })().finally(()=>{delete input.dataset.saving;input.removeAttribute('aria-busy');input.checked=on();input._base=input.checked;input.disabled=!allowed()||!CONF;SuiteSettings.refresh();});
        };
      };
      const paint=(box,label,hint,on,allowed)=>{
        const input=box.querySelector('input');box.querySelector('label').textContent=label;box.querySelector('.hint').textContent=hint;
        if(!input.dataset.saving){input.checked=on();input._base=input.checked;input.disabled=!allowed()||!CONF;}
      };
      const switches=[
        ['suite-classifier-enabled','suite-classifier','enabled',()=>CONF?.enabled!==false,()=>!DEMO,message=>saveConf(message),'mail: update scheduled classifier',T('定时整理','Scheduled sorting'),''],
        ['suite-dealt-read','suite-dealt-settings','mark_dealt_read',()=>CONF?.mark_dealt_read!==false,()=>true,async message=>{if(!DEMO)await saveConf(message);},'mail: update dealt read preference',T('处理完和清理的邮件标为已读','Mark done and cleaned mail as read'),T('下次整理时生效。','Applies at the next sort.')],
        ['suite-second-mailbox','suite-second-settings','second_mailbox_enabled',()=>CONF?.second_mailbox_enabled===true,()=>true,async message=>{if(!DEMO)await saveConf(message);},'mail: update second mailbox switch',T('第二邮箱','Second mailbox'),T('需要在数据仓库设好密钥。关闭会暂停它的整理和撤销。','Needs repository secrets. Off pauses its sorting and Undo.')],
      ];
      for(const [id,holder,key,on,allowed,write,message,label,hint]of switches){
        const box=row(id,holder);wire(box,key,on,write,message,allowed);paint(box,label,hint,on,allowed);
      }
      const heading=(name,text)=>{let h=container.querySelector('#'+name);if(!h){h=document.createElement('h2');h.id=name;container.append(h);}h.textContent=text;};
      heading('mail-group-cleanup',T('清理','Cleanup'));
      HeadersortBoard.renderSettings?.(container);
      heading('mail-group-appearance',T('外观','Appearance'));
      let palette=container.querySelector('#suite-palette');if(!palette){const line=document.createElement('div'),label=document.createElement('label');line.className='suite-row';label.htmlFor='suite-palette';palette=document.createElement('select');palette.id='suite-palette';line.append(label,palette);container.append(line);palette.onchange=()=>{try{R.write(adapter.app,{palette:palette.value});kit.setPalette(palette.value);SuiteSettings.refresh();}catch{SuiteHeaderEntry.announce(settingsAdapter.language()==='zh'?'无法保存配色，请重试。':'Could not save the palette. Try again.');}};}palette.previousElementSibling.textContent=T('配色','Palette');palette.replaceChildren(...kit.palette.values.map(value=>{const option=document.createElement('option');option.value=value;option.textContent=T(kit.palette.labels[value].zh,kit.palette.labels[value].en);return option;}));palette.value=R.read(adapter.app).palette??kit.palette.legacy();kit.shortcuts(container);
      // Quiet links after everything else.
      const body=container.closest('.suite-panel-body');
      let links=body.querySelector('#mail-links');if(!links){
        links=document.createElement('div');links.id='mail-links';
        const review=document.createElement('button'),source=document.createElement('a');review.type='button';review.id='suite-mail-review';source.href='https://github.com/NickkkLian/Mail-Sorter';source.target='_blank';source.rel='noopener';
        review.onclick=async()=>{await settings.close();if(!document.querySelector('#suite-settings').open)globalThis.Mailroom?.openSheet(review);};
        links.append(review,source);body.append(links);
      }
      links.querySelector('button').textContent=T('打开清理清单','Open the cleanup list');links.querySelector('a').textContent=T('源码和配置说明','Source and setup guide');
    },
    install(settings){gear.onclick=()=>settings.open();H.gear(gear,T('设置','Settings'));},
  };
})();
