import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, configured, missing, examDates } from './firebase';

const CAPACITY = 20;
const validDates = [...new Set(examDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
const prettyDate = (value) => new Date(value + 'T00:00:00').toLocaleDateString('en-GB', {day:'numeric',month:'long',year:'numeric'});
function App() {
  const [user,setUser] = useState(null);
  const [authReady,setAuthReady] = useState(false);
  const [selectedDate,setSelectedDate] = useState('');
  const [quantity,setQuantity] = useState(1);
  const [records,setRecords] = useState({});
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  useEffect(() => {
    if (!configured) { setAuthReady(true); return; }
    return onAuthStateChanged(auth,(u)=>{setUser(u);setAuthReady(true);});
  },[]);
  useEffect(() => {
    if (!configured || !db || !validDates.length) return;
    const unsubs = validDates.map((date) => onSnapshot(doc(db,'examDates',date),(snap)=>{
      setRecords((old)=>({...old,[date]:snap.exists()?snap.data():{selectedCount:0}}));
    },(e)=>setError(e.message)));
    return () => unsubs.forEach((u)=>u());
  },[]);
  const remaining = useMemo(()=>Math.max(0,CAPACITY-(records[selectedDate]?.selectedCount||0)),[records,selectedDate]);
  useEffect(()=>{if(quantity>remaining && remaining>0)setQuantity(remaining);},[remaining,quantity]);
  async function login(){setError('');try{await signInWithPopup(auth,googleProvider);}catch(e){setError(e.message);}}
  async function submit(){
    if(!user||!selectedDate||busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      await runTransaction(db,async(tx)=>{
        const dateRef=doc(db,'examDates',selectedDate);
        const selectionRef=doc(db,'examDates',selectedDate,'selections',user.uid);
        const [dateSnap,selectionSnap]=await Promise.all([tx.get(dateRef),tx.get(selectionRef)]);
        if(selectionSnap.exists()) throw new Error('You have already submitted a selection for this date.');
        const current=dateSnap.exists()?(dateSnap.data().selectedCount||0):0;
        if(current+quantity>CAPACITY) throw new Error('Not enough spaces remain. Please choose a smaller number.');
        tx.set(dateRef,{date:selectedDate,selectedCount:current+quantity,updatedAt:serverTimestamp()},{merge:true});
        tx.set(selectionRef,{uid:user.uid,displayName:user.displayName||'',quantity,createdAt:serverTimestamp()});
      });
      setNotice('Your selection has been saved successfully.');
    }catch(e){setError(e.message||'Could not save your selection. Please try again.');}
    finally{setBusy(false);}
  }
  if(!authReady)return <main className="center"><div className="spinner"/><p>Loading portal…</p></main>;
  return <main className="shell">
    <header className="top"><div className="brand"><div className="brand-mark">BAF</div><div><span className="eyebrow">EXAMINE</span><h1>Selection Portal</h1></div></div><span className="secure">SECURE PORTAL</span></header>
    <section className="hero"><p className="eyebrow">DATE-WISE COLLECTION</p><h2>Choose your exam date.<br/><span>Submit your selection.</span></h2><p className="sub">Select a date and the number of humans to be recorded. Each date closes automatically when all 20 slots are filled.</p></section>
    {!configured ? <section className="panel setup"><div className="setup-icon">!</div><h3>Firebase setup required</h3><p>The app is deployed, but Google sign-in and saving are not active until Firebase is connected.</p><p className="muted">Missing Vercel environment variables:</p><ul>{missing.map(k=><li key={k}><code>{k}</code></li>)}</ul><p className="muted">Add these variables in Vercel, configure Google as a Firebase Authentication provider, and add this site's domain to Firebase authorized domains. See the repository README for the full setup.</p></section>
    : !user ? <section className="panel login"><div className="google">G</div><h3>Sign in to continue</h3><p>Use your Google account to access the selection portal.</p><button className="primary" onClick={login}>Continue with Google</button></section>
    : <><section className="account"><div className="avatar">{(user.displayName||user.email||'U').slice(0,1).toUpperCase()}</div><div className="account-info"><strong>{user.displayName||'Signed in'}</strong><span>{user.email}</span></div><button className="quiet" onClick={()=>signOut(auth)}>Sign out</button></section>
      <section className="panel form-panel"><div className="section-heading"><div><p className="eyebrow">STEP 01</p><h3>Select a date</h3></div><span className="counter">{validDates.length} dates</span></div>
      {validDates.length===0?<div className="empty">No exam dates have been configured yet. Add the date list to <code>VITE_EXAM_DATES</code> in Vercel as a JSON array, for example <code>["2027-01-10","2027-01-12"]</code>.</div>:<div className="date-grid">{validDates.map(date=>{const count=records[date]?.selectedCount||0;const closed=count>=CAPACITY;return <button key={date} disabled={closed} onClick={()=>{setSelectedDate(date);setNotice('');setError('');setQuantity(1);}} className={'date-card '+(selectedDate===date?'active ':'')+(closed?'closed':'')}><span>{prettyDate(date)}</span><strong>{closed?'FULL':count+'/'+CAPACITY}</strong><small>{closed?'No spaces left':CAPACITY-count+' spaces left'}</small></button>})}</div>}
      {selectedDate&&validDates.length>0&&<><div className="divider"/><div className="section-heading"><div><p className="eyebrow">STEP 02</p><h3>Number of humans</h3><p className="muted">{prettyDate(selectedDate)}</p></div><div className="quantity">{quantity}</div></div><input aria-label="Number of humans" type="range" min="1" max={Math.max(1,Math.min(CAPACITY,remaining))} value={Math.min(quantity,Math.max(1,remaining))} onChange={e=>setQuantity(Number(e.target.value))} disabled={remaining===0} /><div className="range-labels"><span>1 person</span><span>Up to {Math.min(CAPACITY,remaining)}</span></div><div className="capacity"><div><span>Selected so far</span><strong>{records[selectedDate]?.selectedCount||0} / {CAPACITY}</strong></div><div className="track"><i style={{width:((records[selectedDate]?.selectedCount||0)/CAPACITY*100)+'%'}}/></div></div><button className="primary submit" onClick={submit} disabled={busy||remaining===0}>{busy?'Saving…':'Submit selection'}</button><p className="fine">One submission per Google account for each date. Submissions are checked atomically to prevent overbooking.</p></>}
      {notice&&<p className="success">{notice}</p>}{error&&<p className="error">{error}</p>}</section></>}
    <footer>BAF Examine <span>•</span> Selection Collection Portal</footer>
  </main>;
}
export default App;