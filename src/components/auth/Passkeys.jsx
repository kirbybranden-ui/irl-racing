import React,{useState,useEffect} from 'react';
import {supabase} from '../../lib/supabase';
import {refreshLeagueAccess} from '../../lib/roleAccess';
const auth=supabase.auth;
const available=()=>window.isSecureContext && !!window.PublicKeyCredential && typeof auth.signInWithPasskey==='function';
function failure(e){
 if(e?.code==='passkey_disabled')return 'Passkeys are not enabled for BRL yet. Use your password.';
 if(e?.code==='too_many_passkeys')return 'Remove an unused passkey before adding another.';
 if(e?.name==='NotAllowedError'||/cancel|aborted|timed out|not allowed/i.test(e?.message||''))return 'Passkey prompt closed. Try again or use your password.';
 return e?.message||'Unable to use this passkey. You can still sign in with your password.';
}
const style={display:'flex',alignItems:'center',justifyContent:'center',gap:10,minHeight:50,width:'100%',margin:'12px 0',background:'#18191e',color:'white',border:0,borderRadius:12,fontSize:16,fontWeight:750};
function Mark(){return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round"><path d="M3 8V5Q3 3 5 3H8M16 3h3q2 0 2 2v3M21 16v3q0 2-2 2h-3M8 21H5q-2 0-2-2v-3M8 9v2m8-2v2m-4-2v4h-1m-3 2q4 4 8 0"/></svg>}
export function PasskeyLogin({next,busy,setBusy}){
 const [error,setError]=useState('');
 if(!available())return null;
 async function login(){
   setBusy(true);setError('');
   try{
     const {data,error}=await auth.signInWithPasskey();
     if(error)throw error;
     if(!data?.session?.user?.id)throw Error('Passkey sign-in was not completed.');
     const account=await refreshLeagueAccess();
     if(!account?.userId || account.userId!==data.session.user.id)throw Error('Unable to verify your BRL account. Reload to retry.');
     const target=typeof next==='string'&&/^\/(?![\/\\])/.test(next)&&new URL(next,location.origin).origin===location.origin?next:'/career';
     location.replace(account.agreementRequired?'/user-agreement?next='+encodeURIComponent(target):target);
   }catch(e){setError(failure(e));setBusy(false)}
 }
 return <><button type="button" style={style} disabled={busy} onClick={login}><Mark/>Sign in with a passkey</button>
 <small>Use Face ID, Touch ID or your device unlock. Set up a passkey in My Career → Account.</small>
 {error&&<p role="alert" className="career-error">{error}</p>}</>;
}
export function PasskeySettings(){
 const [keys,setKeys]=useState([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 async function list(){
   const result=await auth.passkey.list();
   if(result.error)throw result.error;
   setKeys(result.data||[]);
 }
 useEffect(()=>{if(available())list().catch(e=>setError(failure(e)))},[]);
 async function act(id){
   if(id&&!window.confirm('Remove this passkey from BRL? You can still use your password.'))return;
   setBusy(true);setError('');setNotice('');
   try{
     const result=id?await auth.passkey.delete({passkeyId:id}):await auth.registerPasskey();
     if(result.error)throw result.error;
     setNotice(id?'Passkey removed.':'Passkey added. Choose Sign in with a passkey next time.');
     await list();
   }catch(e){setError(failure(e))}finally{setBusy(false)}
 }
 return <section className="career-card"><h2>Face ID &amp; passkeys</h2>
 {available()?<>
 <p>Save a passkey to sign in with Face ID, Touch ID or your device unlock. Your password still works.</p>
 <button type="button" disabled={busy} onClick={()=>act()} style={style}><Mark/>Add a passkey</button>
 {keys.map((k,i)=><div key={k.id} className="career-row"><span>{k.friendly_name||'Passkey '+(i+1)} · {new Date(k.created_at).toLocaleDateString()}</span>
 <button type="button" disabled={busy} onClick={()=>act(k.id)}>Remove</button></div>)}
 {notice&&<p role="status">{notice}</p>}{error&&<p className="career-error" role="alert">{error}</p>}</>:<p>Passkeys are unavailable in this browser or app version. Use your password.</p>}</section>
}
