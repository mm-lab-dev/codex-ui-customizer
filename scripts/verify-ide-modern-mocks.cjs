"use strict";

// Native 26.1120 header dependencies. The rendered header/history functions
// themselves come from the reviewed fixture, not replicas of their behavior.
module.exports = String.raw`
const cache={c:size=>React.useMemo(()=>Array(size).fill(Symbol.for('react.memo_cache_sentinel')),[])};
nn=gt=bt=Vt=Ct=Dt=qt=cache;$=Y=X=Z=Q=wt=Ot=jsx;It=Ht=Jt=React;
Ft=_t={default:(items,key)=>{const seen=new Set;return items.filter(item=>{const k=typeof key==='function'?key(item):item[key];if(seen.has(k))return false;seen.add(k);return true})}};
r=()=>React;d=()=>jsx;__cucDirectoryProjects={};__cucDirectoryPinsQuery={};__cucDirectoryStateQuery={};ze={};Yt={};rt={};j={};lt={};ut={};F={};
const projectListeners=new Set,pendingStarts=[];
let pinsQuery={data:{threadIds:[]}}, savedQuery={data:null}, pinCalls=0, nativePinCalls=0, rejectPin=false, stateTail=Promise.resolve(), metadataMissing=false, hostResolutionMissing=false;
const nativeScope={get:noop};
__cucDirectoryPinHost=(get,id)=>hostResolutionMissing?null:conversations.find(row=>row.conversationId===id)?.hostId;
__cucDirectorySetPin=async()=>{nativePinCalls++;return true};
__cucDirectoryAwaitRpc=value=>Promise.resolve(value);
__cucDirectoryBridge={applicationState:{read:async key=>({value:JSON.parse(localStorage.getItem('harness.host.'+key)??'null')}),write:async(key,value)=>{pinCalls++;await new Promise(resolve=>setTimeout(resolve,20));if(rejectPin){rejectPin=false;return{success:false}}localStorage.setItem('harness.host.'+key,JSON.stringify(value));return{success:true}}}};
__cucDirectoryUpdateState=(scope,key,update)=>{const next=stateTail.catch(()=>{}).then(async()=>{const current=await __cucDirectoryBridge.applicationState.read(key),value=update(current.value);if(!(await __cucDirectoryBridge.applicationState.write(key,value)).success)throw Error('Host save failed');savedQuery={data:value};for(const listener of projectListeners)listener()});stateTail=next;return next};
k=atom=>React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>atom===__cucDirectoryProjects?projects:atom===__cucDirectoryPinsQuery?pinsQuery:atom===ze?pendingStarts:false);nt='updated_at';
S=(atom,arg)=>atom===__cucDirectoryStateQuery?React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>savedQuery):atom===rt?new Map:atom===j?{summary:metadataMissing?undefined:conversations.find(row=>row.conversationId===(arg.threadId==='alias-A1'?'A1':arg.threadId)&&row.hostId===arg.hostId)}:
 atom===ut?arg.map(row=>({...row,title:conversations.find(c=>c.conversationId===row.threadId)?.title})):atom===F?false:[];
let routePath='/new';p=()=>{const route=React.useSyncExternalStore(listener=>{projectListeners.add(listener);return()=>projectListeners.delete(listener)},()=>routePath),url=new URL(route,'https://example.invalid');return{pathname:url.pathname,search:url.search}};s=()=>{const match=/^\/local\/([^/]+)$/.exec(p().pathname);return match?{params:{conversationId:decodeURIComponent(match[1])}}:null};N=id=>id;be=pathname=>pathname==='/new';me='/new';te=()=>({data:conversations});De=()=>[];Ze=()=>true;Je=id=>'local:'+id;z=()=>false;
Ue=()=>({cancelPendingWorktree:noop});Ye=()=>noop;x=()=>nativeScope;je=fn=>fn;
_=(...parts)=>parts.filter(Boolean).join(' ');ye=(title,query)=>(title??'').toLowerCase().includes(query);
const format=(message,values={})=>message.id?.startsWith('codex.recentTasksMenu.trigger')||/in progress/.test(message.defaultMessage??'')?'History':(message.defaultMessage??message.id).replace(/\{total\}/g,values.total??'');
v=()=>({formatMessage:format});l=props=>format(props,props.values);G=()=>jsx.jsx('span',{children:'now'});
W=hprops=>jsx.jsx('button',{onClick:hprops.onClick,'aria-label':hprops['aria-label'],children:hprops.children});
c=props=>props.children;I=Ke=Te=Oe=Le=()=>null;
ie=props=>jsx.jsxs(React.Fragment,{children:[jsx.jsx('div',{key:'trigger',children:props.triggerButton}),props.open?jsx.jsx('div',{key:'popup','data-history-popup':'',style:{position:'absolute',zIndex:100,top:'60px',left:'12px',width:'calc(100vw - 50px)',maxWidth:'740px',maxHeight:'480px',overflow:'auto',background:'#202124',border:'1px solid #666',borderRadius:'12px',padding:'10px',boxSizing:'border-box'},children:props.children}):null]});
K=props=>jsx.jsx('input',{id:props.id,type:'text',value:props.value??props.inputProps?.value??props.searchQuery,placeholder:props.placeholder,onChange:props.onChange??props.inputProps?.onChange});
oe={Section:props=>jsx.jsx('section',{children:props.children})};re=props=>jsx.jsx('div',{children:props.children});
`;
