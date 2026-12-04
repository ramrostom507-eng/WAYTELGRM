import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Check, Globe2, LogOut, MessageCircle, Moon, Plus, Search, Send, ShieldCheck, Sun, UserRound, X } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

type Profile = { id: string; username: string | null; display_name: string; preferred_language: string; avatar_url?: string | null }
type Conversation = { id: string; title: string | null; conversation_type: 'direct' | 'group'; updated_at: string }
type Message = { id: string; conversation_id: string; sender_id: string; body: string; original_language: string; created_at: string }
type Person = { id: string; username: string | null; display_name: string; preferred_language: string }

const languages = [{code:'ar',name:'العربية'},{code:'en',name:'English'},{code:'fr',name:'Français'},{code:'de',name:'Deutsch'},{code:'es',name:'Español'},{code:'tr',name:'Türkçe'},{code:'ur',name:'اردو'},{code:'hi',name:'हिन्दी'},{code:'zh',name:'中文'},{code:'ru',name:'Русский'}]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [booting, setBooting] = useState(true)
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [showNew, setShowNew] = useState(false)
  const [dark, setDark] = useState(true)
  const [language, setLanguage] = useState('ar')

  const activeConversation = useMemo(() => conversations.find(c => c.id === activeId), [conversations, activeId])

  const loadProfile = useCallback(async (userId: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (data) {
      if (!data.username) {
        const username = 'user_' + userId.slice(0, 8)
        const { data: updated } = await supabase.from('profiles').update({ username }).eq('id', userId).select('*').single()
        if (updated) { setProfile(updated as Profile); setLanguage(updated.preferred_language || 'ar'); return }
      }
      setProfile(data as Profile)
      setLanguage(data.preferred_language || 'ar')
      return
    }
    const user = (await supabase.auth.getUser()).data.user
    const name = user?.phone || 'WAYTELGRM user'
    const { data: created, error } = await supabase.from('profiles').upsert({
      id: userId, username: 'user_' + userId.slice(0, 8), display_name: name, bio: '', preferred_language: 'ar',
    }).select('*').single()
    if (error) setNotice('تعذر إنشاء الملف الشخصي: ' + error.message)
    else setProfile(created as Profile)
  }, [])

  const loadConversations = useCallback(async () => {
    if (!session?.user.id) return
    const { data: memberships, error: memberError } = await supabase.from('conversation_members').select('conversation_id').eq('user_id', session.user.id)
    if (memberError) { setNotice('تعذر تحميل المحادثات: ' + memberError.message); return }
    const ids = (memberships || []).map((m: {conversation_id:string}) => m.conversation_id)
    if (!ids.length) { setConversations([]); setActiveId(''); return }
    const { data, error } = await supabase.from('conversations').select('id,title,conversation_type,updated_at').in('id', ids).order('updated_at', {ascending:false})
    if (error) { setNotice('تعذر تحميل المحادثات: ' + error.message); return }
    const rows = (data || []) as Conversation[]
    setConversations(rows)
    if (!activeId && rows[0]) setActiveId(rows[0].id)
  }, [session, activeId])

  const loadMessages = useCallback(async (id: string) => {
    if (!id) return
    const { data, error } = await supabase.from('messages').select('id,conversation_id,sender_id,body,original_language,created_at').eq('conversation_id', id).is('deleted_at', null).order('created_at', {ascending:true}).limit(100)
    if (error) setNotice('تعذر تحميل الرسائل: ' + error.message)
    else setMessages((data || []) as Message[])
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({data}) => {
      setSession(data.session)
      if (data.session) void loadProfile(data.session.user.id)
      setBooting(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (next) setTimeout(() => void loadProfile(next.user.id), 0)
      else { setProfile(null); setConversations([]); setMessages([]) }
    })
    return () => listener.subscription.unsubscribe()
  }, [loadProfile])

  useEffect(() => { if (session) void loadConversations() }, [session, loadConversations])
  useEffect(() => { if (activeId) void loadMessages(activeId); else setMessages([]) }, [activeId, loadMessages])
  useEffect(() => {
    if (!session || !activeId) return
    const channel = supabase.channel('waytelgrm-messages-' + activeId)
      .on('postgres_changes', {event:'*', schema:'public', table:'messages', filter:'conversation_id=eq.' + activeId}, () => void loadMessages(activeId))
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [session, activeId, loadMessages])

  async function sendOtp(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice('')
    const { error } = await supabase.auth.signInWithOtp({ phone: phone.trim() })
    setBusy(false)
    if (error) setNotice(error.message)
    else { setOtpSent(true); setNotice('أرسلنا رمز التحقق إذا كان مزوّد الرسائل مفعّلاً.') }
  }
  async function verifyOtp(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice('')
    const { error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: 'sms' })
    setBusy(false)
    if (error) setNotice(error.message)
  }
  async function sendMessage(e: FormEvent) {
    e.preventDefault()
    if (!draft.trim() || !activeId || !session) return
    const body = draft.trim(); setDraft('')
    const { error } = await supabase.from('messages').insert({
      conversation_id: activeId, sender_id: session.user.id, body,
      original_language: profile?.preferred_language || language, message_type: 'text',
    })
    if (error) { setDraft(body); setNotice('لم تُرسل الرسالة: ' + error.message) }
    else await loadMessages(activeId)
  }
  async function findPeople(e: FormEvent) {
    e.preventDefault()
    const term = search.trim().replace(/^@/, '')
    if (term.length < 3) return
    const { data, error } = await supabase.from('profiles').select('id,username,display_name,preferred_language').ilike('username', term).neq('id', session?.user.id || '').limit(10)
    if (error) setNotice(error.message)
    else setPeople((data || []) as Person[])
  }
  async function startChat(person: Person) {
    if (!session) return
    setBusy(true); setNotice('')
    const { data: conversation, error } = await supabase.from('conversations').insert({conversation_type:'direct', created_by:session.user.id}).select('id,title,conversation_type,updated_at').single()
    if (error) { setBusy(false); setNotice(error.message); return }
    const { error: memberError } = await supabase.from('conversation_members').insert([
      {conversation_id:conversation.id,user_id:session.user.id,member_role:'member'},
      {conversation_id:conversation.id,user_id:person.id,member_role:'member'},
    ])
    setBusy(false)
    if (memberError) { setNotice(memberError.message); return }
    setConversations(prev => [conversation as Conversation, ...prev])
    setActiveId(conversation.id); setShowNew(false); setSearch(''); setPeople([])
  }
  async function saveLanguage(value: string) {
    setLanguage(value)
    if (!session) return
    const { error } = await supabase.from('profiles').update({preferred_language:value}).eq('id',session.user.id)
    if (error) setNotice(error.message)
    else setProfile(p => p ? {...p, preferred_language:value} : p)
  }

  if (booting) return <div className="splash"><div className="brand-mark">W</div><span>WAYTELGRM</span><small>تواصل بلا حدود</small></div>

  if (!session) return <main className="auth-page" dir="rtl">
    <div className="auth-glow one"/><div className="auth-glow two"/>
    <section className="auth-card">
      <div className="brand-lockup"><div className="brand-mark">W</div><div><strong>WAYTELGRM</strong><span>تكلّم بلغتك حول العالم</span></div></div>
      <div className="auth-illustration"><div className="bubble bubble-a">مرحبا 👋</div><div className="bubble bubble-b">Hello!</div><div className="bubble bubble-c">Bonjour</div><Globe2 size={76} strokeWidth={1.1}/></div>
      <h1>العالم أقرب بلغتك.</h1>
      <p className="muted">تواصل مع أي شخص، واترك اللغة علينا.</p>
      <form onSubmit={otpSent ? verifyOtp : sendOtp} className="auth-form">
        {!otpSent ? <><label>رقم هاتفك مع مفتاح الدولة</label><input type="tel" autoComplete="tel" placeholder="+33 6 12 34 56 78" value={phone} onChange={e=>setPhone(e.target.value)} required/><button className="primary" disabled={busy || phone.trim().length < 7}>{busy?'جارٍ الإرسال...':'إرسال رمز التحقق'} <ArrowUpRight size={18}/></button></> :
        <><label>رمز التحقق المرسل إلى {phone}</label><input inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="000000" value={otp} onChange={e=>setOtp(e.target.value)} required/><button className="primary" disabled={busy || otp.length < 4}>{busy?'جارٍ التحقق...':'تأكيد الدخول'} <ArrowUpRight size={18}/></button><button type="button" className="text-button" onClick={()=>{setOtpSent(false);setOtp('')}}>تغيير رقم الهاتف</button></>}
      </form>
      {notice && <p className="notice">{notice}</p>}
      <div className="auth-foot"><ShieldCheck size={15}/> اتصالك محمي بسياسات الوصول الآمن.</div>
    </section>
    <footer>WAYTELGRM · تواصل بلغتك، أينما كنت</footer>
  </main>

  return <main className={dark?'app dark':'app light'} dir="rtl">
    <aside className="sidebar">
      <header className="side-head"><div className="brand-mark small">W</div><div className="brand-name">WAYTELGRM<span>GLOBAL MESSAGING</span></div><button className="icon-btn" title="محادثة جديدة" onClick={()=>setShowNew(true)}><Plus/></button></header>
      <div className="welcome"><span className="online-dot"/> متصل الآن <span className="welcome-user">{profile?.display_name}</span></div>
      <div className="side-search"><Search size={17}/><input placeholder="ابحث في محادثاتك" aria-label="بحث"/></div>
      <div className="section-label">الرسائل <span>{conversations.length}</span></div>
      <div className="conversation-list">
        {conversations.map(c=><button key={c.id} className={'conversation-item '+(activeId===c.id?'selected':'')} onClick={()=>setActiveId(c.id)}>
          <div className="avatar">{(c.title || (c.conversation_type==='group'?'م':'م')).slice(0,1)}</div><div className="conv-copy"><strong>{c.title || 'محادثة مباشرة'}</strong><span>افتح المحادثة لمتابعة الرسائل</span></div><small>{new Date(c.updated_at).toLocaleDateString('ar')}</small>
        </button>)}
        {!conversations.length && <div className="empty-side"><MessageCircle size={26}/><p>لا توجد محادثات بعد</p><button className="outline-btn" onClick={()=>setShowNew(true)}>ابدأ محادثة</button></div>}
      </div>
      <div className="side-bottom">
        <div className="profile-row"><div className="avatar profile-avatar"><UserRound size={18}/></div><div><strong>{profile?.display_name || 'حسابي'}</strong><span>@{profile?.username || 'waytelgrm'}</span></div><button className="icon-btn" title="تسجيل الخروج" onClick={()=>void supabase.auth.signOut()}><LogOut size={17}/></button></div>
        <div className="preferences"><Globe2 size={16}/><select value={language} onChange={e=>void saveLanguage(e.target.value)} aria-label="لغة التطبيق">{languages.map(l=><option key={l.code} value={l.code}>{l.name}</option>)}</select><button className="icon-btn" onClick={()=>setDark(v=>!v)} title="تغيير المظهر">{dark?<Sun size={17}/>:<Moon size={17}/>}</button></div>
      </div>
    </aside>
    <section className="chat-area">
      <header className="chat-header">
        <div className="avatar header-avatar">{activeConversation?.title?.slice(0,1)||'W'}</div>
        <div className="chat-title"><strong>{activeConversation?.title || (activeConversation?'محادثة مباشرة':'أهلاً بك في WAYTELGRM')}</strong><span>{activeConversation?'محادثة مشفّرة بالوصول المصرّح':'منصتك للتواصل حول العالم'}</span></div>
        <div className="header-actions"><span className="secure-label"><ShieldCheck size={15}/> اتصال آمن</span><button className="icon-btn" onClick={()=>setShowNew(true)} title="محادثة جديدة"><Plus/></button></div>
      </header>
      <div className="messages-area">
        {!activeId ? <div className="welcome-panel"><div className="welcome-orb"><Globe2 size={56}/></div><h2>كل العالم في محادثة واحدة.</h2><p>ابدأ محادثة جديدة وتواصل بلغتك.</p><button className="primary compact" onClick={()=>setShowNew(true)}>ابدأ محادثة <ArrowUpRight size={17}/></button><small>الترجمة التلقائية قيد التطوير وستظهر هنا عند تفعيلها.</small></div> :
          <><div className="date-pill">بداية المحادثة</div>{messages.map(m=><div key={m.id} className={'message-row '+(m.sender_id===session.user.id?'mine':'theirs')}><div className="message-bubble"><p>{m.body}</p><div className="message-meta"><time>{new Date(m.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time>{m.sender_id===session.user.id&&<Check size={13}/>}</div></div></div>)}{!messages.length&&<div className="no-messages">ابدأ أول رسالة في هذه المحادثة 👋</div>}</>
        }
      </div>
      {activeId && <form className="composer" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="اكتب رسالتك بلغتك..." aria-label="نص الرسالة"/><span className="composer-hint">تُحفظ بلغتك الأصلية</span><button className="send-btn" disabled={!draft.trim()} aria-label="إرسال"><Send size={19}/></button></form>}
      {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')}><X size={15}/></button></div>}
    </section>
    {showNew && <div className="modal-backdrop" onClick={()=>setShowNew(false)}><section className="new-chat-modal" onClick={e=>e.stopPropagation()}><header><div><strong>محادثة جديدة</strong><span>ابحث عن اسم المستخدم</span></div><button className="icon-btn" onClick={()=>setShowNew(false)}><X/></button></header><form onSubmit={findPeople} className="people-search"><Search size={18}/><input autoFocus value={search} onChange={e=>setSearch(e.target.value)} placeholder="@username (3 أحرف على الأقل)"/><button className="primary compact">بحث</button></form><div className="people-results">{people.map(p=><button key={p.id} onClick={()=>void startChat(p)} disabled={busy}><div className="avatar"><UserRound size={18}/></div><div><strong>{p.display_name}</strong><span>@{p.username || 'بدون اسم مستخدم'} · {p.preferred_language}</span></div><ArrowUpRight size={17}/></button>)}{!people.length&&<p>اكتب اسم المستخدم للعثور على الأشخاص.</p>}</div></section></div>}
    <button className="mobile-new" onClick={()=>setShowNew(true)}><Plus/></button>
  </main>
}