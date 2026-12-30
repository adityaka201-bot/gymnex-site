'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(Number(n)||0);
const allPlans=()=>state?.plans||[];
const activePlans=()=>allPlans().filter(p=>p.active);
const planFor=name=>activePlans().find(p=>p.name===name);
let role=null,csrf='',state=null,busy=false,online=false,last={},staffEnabled=false,selectedPay='',staffLoaded=false;
const rows=()=>state?.members||[],today=()=>state?.today||'',owner=()=>role==='owner';
const names={dashboard:'Overview',members:'Members',register:'Registration',payments:'Demo payments',ledger:'Payment history',plans:'Membership plans',expiry:'Expiry reminders',analytics:'Reports & analytics',health:'System health',automation:'Automations',staff:'Staff access',attendance:'Attendance & QR'};
const status=m=>m.start_date>today()?'Future start':m.expiry_date<today()?'Expired':'Active';
const daydiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
const badge=(s,t='neutral')=>'<span class="status status-'+t+'">'+esc(s)+'</span>';
const statBadge=m=>badge(status(m),status(m)==='Active'?'green':status(m)==='Expired'?'red':'blue');
const payBadge=m=>badge(m.payment_status,m.payment_status==='Paid'?'green':'amber');
const route=()=>location.hash.replace(/^#\//,'').split('/').filter(Boolean);
const href=(path)=>'#/'+path;
const button=(text,attrs='',primary=false)=>'<button class="button '+(primary?'primary':'outline')+'" '+attrs+'>'+esc(text)+'</button>';
const link=(text,path,primary=false)=>'<a class="button '+(primary?'primary':'outline')+'" href="'+esc(href(path))+'">'+esc(text)+'</a>';
const heading=(title,sub,actions='')=>'<header class="page-heading"><div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div><div class="heading-actions">'+actions+'</div></header>';
const panel=(title,body,desc='',cls='')=>'<section class="panel '+cls+'"><h2>'+esc(title)+'</h2>'+(desc?'<p class="panel-description">'+esc(desc)+'</p>':'')+body+'</section>';
const metric=(label,val,ctx,accent=false)=>'<section class="panel metric"><span class="metric-label">'+esc(label)+'</span><strong class="metric-value '+(accent?'accent ':'')+(String(val).startsWith('₹')?'money-number':'')+'">'+esc(val)+'</strong><span class="metric-context">'+esc(ctx)+'</span></section>';
const grid=(parts)=>'<div class="stats-grid">'+parts.join('')+'</div>';
const plans=()=>activePlans().map(p=>'<option value="'+esc(p.name)+'">'+esc(p.name)+' · '+money(p.fee)+'</option>').join('');
const need=()=>!online||busy?'disabled':'';
const memberLink=m=>'<a class="member-link" href="#/members/'+encodeURIComponent(m.member_id)+'"><span class="avatar member-avatar">'+esc(m.name.split(' ').slice(1,3).map(i=>i[0]).join('').toUpperCase()||'D')+'</span><span><strong>'+esc(m.name)+'</strong><small>'+esc(m.member_id)+'</small></span></a>';
const empty=(text)=>'<div class="empty-state"><h3>'+esc(text)+'</h3></div>';

async function api(path,body){
 const opts={cache:'no-store',headers:{}};
 if(body!==undefined){opts.method='POST';opts.headers={'Content-Type':'application/json','X-Gymnex-CSRF':csrf};opts.body=JSON.stringify(body)}
 let r=await GXDemo.request(path,opts);let j=await r.json();
 if(!r.ok){if(r.status===401&&path!=='/api/login'){showLogin('Choose a demo role.')}throw new Error(j.error||'Local request failed.')}
 return j
}
function msg(s,error=false){$('message').textContent=s;$('message').className='toast'+(error?' error-toast':'');$('message').hidden=!s;}
function setConnection(ok,text){online=ok;$('connection').className='status status-connection '+(ok?'status-green':'status-red');$('connection').textContent=text;}
function showLogin(message=''){stopCamera();attCardId='';attDay='';ledgerFilter={q:'',month:'',action:'',status:'',page:1,member:''};role=null;csrf='';state=null;last={};staffLoaded=false;busy=false;online=false;$('workspace').hidden=true;$('login').hidden=false;$('loginMessage').textContent=message;$('password').value='';$('loginForm').querySelector('button').disabled=false;msg('')}
function showWorkspace(s){role=s.role;csrf=s.csrf;$('login').hidden=true;$('workspace').hidden=false;$('roleAvatar').textContent=owner()?'O':'S';$('roleLabel').textContent=owner()?'Gym owner':'Gym staff';$('password').value='';nav();}
async function refresh(renderPage=true){
 try{state=await api('/api/state');setConnection(true,'Sandbox ready');if(renderPage)render();}
 catch(e){if(role){state=null;setConnection(false,'Sandbox unavailable');msg(e.message,true);render();}throw e;}
}
function nav(){
 const groups=[['Overview',[['dashboard','▦',''],['members','◎','members'],['register','＋','register']]],
 ['Operations',[['attendance','▣','attendance'],...(owner()?[['payments','▤','payments'],['ledger','▧','ledger'],['plans','▤','plans']]:[]),['expiry','◷','expiry']]],
 ['Insights',owner()?[['analytics','▥','analytics'],['health','◇','health']]:[]],
 ['Workspace',[['automation','↗','automation'],...(owner()?[['staff','⚿','staff']]:[])]]];
 $('navigation').innerHTML=groups.filter(g=>g[1].length).map(([label,items])=>'<div class="nav-group"><p>'+label+'</p>'+items.map(([id,icon,path])=>'<a class="nav-item" data-nav="'+id+'" href="#/'+path+'"><span class="nav-icon" aria-hidden="true">'+icon+'</span><span>'+names[id]+'</span></a>').join('')+'</div>').join('');
}
function activeNav(key){document.querySelectorAll('[data-nav]').forEach(a=>{let b=a.dataset.nav===key;a.classList.toggle('selected',b);if(b)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});$('crumb').textContent=names[key]||'Workspace';}
function toggleMenu(on){$('sidebar').classList.toggle('sidebar-open',on);$('scrim').hidden=!on;$('menu').setAttribute('aria-expanded',String(on));}
$('menu').onclick=()=>toggleMenu(!$('sidebar').classList.contains('sidebar-open'));$('scrim').onclick=()=>toggleMenu(false);

$('navigation').addEventListener('click', event => {
    const link = event.target.closest('[data-nav]');

    if (
        link &&
        $('menu').getAttribute('aria-expanded') === 'true'
    ) {
        toggleMenu(false);
        $('main-content').focus({preventScroll: true});
    }
});

document.addEventListener('keydown', event => {
    if (
        event.key === 'Escape' &&
        $('menu').getAttribute('aria-expanded') === 'true'
    ) {
        toggleMenu(false);
        $('menu').focus();
    }
});

function stats(){let r=rows(),active=r.filter(m=>status(m)==='Active').length,expired=r.filter(m=>status(m)==='Expired').length,pending=r.filter(m=>m.payment_status==='Pending').length,paid=r.filter(m=>m.payment_status==='Paid'),due=r.filter(m=>daydiff(m.expiry_date,today())>=0&&daydiff(m.expiry_date,today())<=7).length;
 return {total:r.length,active,expired,future:r.length-active-expired,pending,paid:paid.length,paidFees:paid.reduce((n,m)=>n+Number(m.fee),0),pendingFees:r.filter(m=>m.payment_status==='Pending').reduce((n,m)=>n+Number(m.fee),0),due}}
function composition(parts){let total=parts.reduce((s,p)=>s+p[1],0);return '<div class="segments" aria-label="Distribution">'+parts.map(p=>'<span style="width:'+(total?100*p[1]/total:0)+'%;background:'+p[2]+'"></span>').join('')+'</div><div class="legend">'+parts.map(p=>'<div class="legend-row"><span class="dot" style="background:'+p[2]+'"></span><span>'+esc(p[0])+'</span><strong>'+esc(p[3]||p[1])+'</strong><span class="legend-pct">'+(total?(100*p[1]/total).toFixed(1):0)+'%</span></div>').join('')+'</div>';}
function cards(s){return grid([metric('Total members',s.total,'fictional member table'),metric('Active memberships',s.active,'Current by date',true),metric('Expired memberships',s.expired,'Renewal follow-up'),metric('Pending payments',s.pending,'Simulated plan status')])}
function chartPanels(s){return '<div class="two-grid">'+panel('Membership status',composition([['Active',s.active,'var(--lime)'],['Expired',s.expired,'var(--amber)'],['Future start',s.future,'var(--blue)']]),'Distribution of current membership records','chart-panel')+panel('Plan fee snapshot','<div class="inline-metric"><strong>'+money(s.paidFees+s.pendingFees)+'</strong><small>Total plan fees</small></div>'+composition([['Paid-status plans',s.paidFees,'var(--lime)',money(s.paidFees)],['Pending plans',s.pendingFees,'var(--amber)',money(s.pendingFees)]]), 'Simulated plan amounts, not collected revenue','chart-panel')+'</div>'}
function dashboard(){let s=stats();return heading(owner()?'Owner dashboard':'Staff dashboard',today()+' · Current fictional member records',link('Add member','register',true))+cards(s)+attendanceDashboard()+(owner()?ledgerDashboard():'')+chartPanels(s)+'<div class="three-grid">'+panel('Expiry & reminders','<div class="inline-metric"><strong>'+s.due+'</strong><small>due in the next 7 days</small></div><p>No live messaging. Run a manual expiry preview.</p>'+link('View expiries','expiry'),'','action-card')+panel('Member management','<div class="inline-metric"><strong>'+s.total+'</strong><small>fictional members</small></div><p>Search member records or register a new demo member.</p>'+link('View members','members'),'','action-card')+panel(owner()?'Automation health':'Automations','<p>Simulated workflow previews. No live workflows or automatic schedules.</p>'+link('View workflows','automation'),'','action-card')+'</div>'}
function memberTable(list){return list.length?'<div class="table-scroll" tabindex="0" role="region" aria-label="Member table"><table><thead><tr><th>Member</th><th>Demo ID</th><th>Plan</th><th>Expiry</th><th>Status</th><th>Payment</th><th>Fee</th></tr></thead><tbody>'+list.map(m=>'<tr><td>'+memberLink(m)+'</td><td class="mono muted">'+esc(m.demo_suffix)+'</td><td>'+esc(m.plan)+'</td><td>'+esc(m.expiry_date)+'</td><td>'+statBadge(m)+'</td><td>'+payBadge(m)+'</td><td>'+money(m.fee)+'</td></tr>').join('')+'</tbody></table></div>':empty('No matching members')}
function members(){return heading('Members','All current fictional member records in this browser session.',link('New member','register',true))+cards(stats())+panel('All members','<div class="filters"><label class="search-field"><input id="search" type="search" aria-label="Search members" placeholder="Search name or member ID"></label><label class="filter-label">Status<select id="statusFilter"><option>All</option><option>Active</option><option>Expired</option><option>Future start</option></select></label><label class="filter-label">Payment<select id="payFilter"><option>All</option><option>Paid</option><option>Pending</option></select></label>'+button('Clear filters','id="clearFilters"')+'</div><div id="memberTable"></div><div id="count" class="table-count"></div>')}
function filterMembers(){let q=$('search').value.toLowerCase().trim(),s=$('statusFilter').value,p=$('payFilter').value;let list=rows().filter(m=>(m.name.toLowerCase().includes(q)||m.member_id.toLowerCase().includes(q)||m.demo_suffix===q)&&(s==='All'||status(m)===s)&&(p==='All'||m.payment_status===p));$('memberTable').innerHTML=memberTable(list);$('count').textContent=list.length+' of '+rows().length+' member records';}
function details(id){let m=rows().find(r=>r.member_id===id);if(!m)return heading('Member not found','Return to the member list.',link('Members','members'));return heading('Member profile','Current membership and simulated payment status.',link('Back to members','members'))+'<section class="panel profile-hero"><span class="avatar large-avatar">'+esc(m.name.split(' ').slice(1,3).map(i=>i[0]).join('')||'D')+'</span><div><h2>'+esc(m.name)+'</h2><p class="mono muted">'+esc(m.member_id)+'</p>'+statBadge(m)+'</div><div class="profile-actions">'+link('QR card','attendance/'+encodeURIComponent(m.member_id))+(owner()?link('Payment & renewal','payments/'+encodeURIComponent(m.member_id),true):'')+'</div></section><div class="two-grid">'+panel('Member details','<dl class="detail-grid"><div><dt>Member ID</dt><dd>'+esc(m.member_id)+'</dd></div><div><dt>Demo ID suffix</dt><dd>'+esc(m.demo_suffix)+'</dd></div><div><dt>Start date</dt><dd>'+esc(m.start_date)+'</dd></div><div><dt>Messaging consent</dt><dd>Disabled</dd></div></dl>')+panel('Current membership','<dl class="detail-grid"><div><dt>Plan</dt><dd>'+esc(m.plan)+'</dd></div><div><dt>Plan fee</dt><dd>'+money(m.fee)+'</dd></div><div><dt>Expiry date</dt><dd>'+esc(m.expiry_date)+'</dd></div><div><dt>Payment status</dt><dd>'+payBadge(m)+'</dd></div></dl>')+'</div>'+panel('Attendance history','<div id="memberAttendance"><p class="muted">Loading attendance…</p></div>','Latest 100 check-ins.')+(owner()?panel('Demo transaction history','<div id="memberLedger"><p class="muted">Loading transactions…</p></div>','Latest five verified or reviewable recorded demo attempts.'):'')}
function register(){let used=new Set(rows().map(m=>m.demo_suffix));let suffix=Array.from({length:100},(_,i)=>String(i).padStart(2,'0')).find(x=>!used.has(x))||'';return heading('Register member','Workflow 01 · Create a fictional member in the fictional member table.',link('Members','members'))+'<div class="form-layout">'+panel('Member information','<form id="regForm"><div class="field-grid"><label class="field">Fictional alias<input id="alias" value="Demo Member" readonly></label><label class="field">Demo ID suffix<input id="suffix" value="'+suffix+'" inputmode="numeric" required maxlength="2" pattern="[0-9]{2}"><small>Choose an unused two-digit ID.</small></label><label class="field">Membership plan<select id="plan">'+plans()+'</select></label><label class="field">Start date<input type="date" id="start" required value="'+esc(today())+'"></label></div><div class="notice"><div><strong>Fictional information only</strong><p>The sandbox generates a member ID and marks the membership pending. Aliases are generated automatically; no personal information is collected.</p></div></div><div class="form-actions">'+link('Cancel','members')+button('Register member','type="submit" '+need(),true)+'</div></form>')+panel('Membership summary','<p id="regPlan" class="summary-plan"></p><div id="regFee" class="metric-value accent"></div><p id="regDuration" class="muted"></p><p class="panel-footer">Payment status: Pending · Demo plan fee only.</p>')+'</div>'}
function payment(id){if(id&&rows().some(r=>r.member_id===id))selectedPay=id;return heading('Demo payments & renewals','Workflow 03 · Update membership status or expiry. No funds collected.',link('Payment history','ledger')+link('Members','members'))+'<div class="form-layout">'+panel('Membership operation','<form id="payForm"><div class="field-grid"><label class="field span-all">Member<select id="payMember" required><option value="">Choose member</option>'+rows().map(m=>'<option value="'+esc(m.member_id)+'" '+(m.member_id===selectedPay?'selected':'')+'>'+esc(m.name+' · '+m.member_id)+'</option>').join('')+'</select></label><label class="field span-all">Operation<select id="payAction" required><option value="">Choose operation</option><option>Confirm pending payment</option><option>Renew membership</option></select></label></div><div id="paySummary" class="form-summary"><p class="muted">Choose a member to view the current plan and expiry.</p></div><div class="form-actions">'+button('Apply demo update','type="submit" '+need(),true)+'</div></form>')+panel('Demo-only operation','<ul class="list-info"><li>Confirm a current pending membership.</li><li>Renew a paid membership using its current expiry.</li><li>Duplicate and stale updates are rejected by the existing workflow.</li><li>No payment gateway or bank information is connected.</li></ul>')+'</div>'+latestReceipt()+panel('Membership payment status',memberTable(rows()),'Current plan snapshots. Verified demo transactions are stored separately.')}
function result(key){let r=last[key];if(!r)return '<p class="muted mini-note">No result in this browser session. Run the workflow to view its output.</p>';let v=r.result||r;return '<div class="result-info">'+esc(r.message||'Workflow response received')+' · '+esc(r.at)+'</div>'+(v.report_text?'<pre class="result-block">'+esc(v.report_text)+'</pre>':'<pre class="result-block">'+esc(JSON.stringify(v,null,2))+'</pre>')}
function expiry(){let list=rows().filter(m=>daydiff(m.expiry_date,today())>=0&&daydiff(m.expiry_date,today())<=7).sort((a,b)=>a.expiry_date.localeCompare(b.expiry_date));return heading('Expiry reminders','Workflow 02 · Preview only; no messages are sent.',button('Run expiry preview','data-run="reminders" '+need(),true))+grid([metric('Expiring within 7 days',list.length,'Current member data'),metric('Due today',list.filter(m=>m.expiry_date===today()).length,'Current dates'),metric('Eligible to send',0,'Messaging disabled'),metric('Messages sent',0,'Preview only')])+panel('Upcoming expiries',memberTable(list),'Membership expiry within the next seven days.')+panel('Simulated response',result('reminders'))}
function legacyAnalytics(){let s=stats();let counts=[...new Set([...allPlans().map(p=>p.name),...rows().map(m=>m.plan)])].map(p=>[p,rows().filter(m=>m.plan===p).length]);return heading('Reports & analytics','Workflow 04 · Current membership snapshot. recorded simulated transactions are separate.',button('Generate owner report','data-run="report" '+need(),true)+button('Export member CSV','id="exportCsv"'))+cards(s)+chartPanels(s)+panel('Plan distribution',counts.map(([p,n])=>'<div class="bar-stat"><span>'+esc(p)+'</span><div class="bar-track"><div class="bar-fill" style="width:'+(s.total?n/s.total*100:0)+'%"></div></div><strong>'+n+'</strong></div>').join(''))+panel('Daily owner report',result('report'),'Computed from the fictional session records.')+panel('Monthly demo amounts',ledgerChart(state.ledger||{})+link('View payment history','ledger'),'Verified operations only; simulated amounts, not collected revenue.')}
function health(){let x=last.health?.result;return heading('System health','Workflow 05 · Manual read-only data audit.',button('Run health check','data-run="health" '+need(),true))+grid([metric('Audit status',x?.health_status?String(x.health_status).replaceAll('_',' '):'Not run','Actual workflow report'),metric('Rows checked',x?.total_rows??'—','Last run'),metric('Errors',x?.error_count??'—','Last run'),metric('Warnings',x?.warning_count??'—','Last run')])+panel('Simulated health report',result('health'),'Automatic error triggers and scheduled monitoring are not connected.')}
function automation(){let actions=[['Member registration','register','Create current fictional membership.'],['Expiry reminders','expiry','Manual preview, no messages.'],...(owner()?[['Demo payment management','payments','Confirm and renew demo memberships.'],['Daily owner report','analytics','Generate current member report.'],['System health','health','Run the data audit.']]:[])];return heading('Automations','Five fictional workflow previews run in this browser tab.')+'<div class="two-grid">'+actions.map(([n,p,d])=>panel(n,'<p class="muted">'+esc(d)+'</p><div class="form-actions">'+link('Open workflow',p)+'</div>')).join('')+'</div>'+panel('Not connected','<ul class="list-info"><li>Automatic scheduled reminders and error triggers</li><li>Real payments and live messaging</li></ul>','These features need dedicated backend workflows before they can be enabled.')}
function staff(){return heading('Staff access','Preview the fictional staff role. Owner demo only.')+panel('Local roles','<div class="table-scroll"><table><thead><tr><th>Role</th><th>Permissions</th><th>Account</th></tr></thead><tbody><tr><td>Owner</td><td>All connected demo workflows and staff management</td><td>'+badge('Enabled','green')+'</td></tr><tr><td>Staff</td><td>View members, register, preview expiries, issue QR cards and check in</td><td>'+badge(staffLoaded?(staffEnabled?'Enabled':'Disabled'):'Loading',staffEnabled?'green':'neutral')+'</td></tr></tbody></table></div><p class="mini-note">Workspace permissions protect this website only. These demo role restrictions are not real authentication or a security boundary.</p>')+panel('Manage demo role','<form id="staffForm"><p class="muted">Enable the fictional staff role for this tab. No password or personal information is required.</p><div class="form-actions">'+button('Enable staff preview','type="submit"',true)+button('Disable staff preview','type="button" id="disableStaff" '+(staffEnabled?'':'disabled'))+'</div></form><p class="mini-note">Roles only change visible demo actions. No authentication, account or password is created.</p>')}
function render(){
 stopCamera();if(!role)return;let [r,a]=route();let key=r||'dashboard';if(!names[key])key='dashboard';
 if(!owner()&&['payments','ledger','plans','analytics','health','staff'].includes(key)){location.hash='#/';return}
 activeNav(key);
 if(!state&&key!=='ledger'){$('page').innerHTML=heading('Connection unavailable','Refresh this fictional demo.');return}
 let content=key==='members'?(a?details(decodeURIComponent(a)):members()):key==='register'?register():key==='payments'?payment(a?decodeURIComponent(a):''):key==='plans'?planPage(a?decodeURIComponent(a):''):key==='ledger'?ledgerPage(a?decodeURIComponent(a):''):key==='attendance'?attendancePage(a?decodeURIComponent(a):''):key==='expiry'?expiry():key==='analytics'?analytics():key==='health'?health():key==='automation'?automation():key==='staff'?staff():dashboard();
 $('page').innerHTML=content;bind(key,a);
}
function paymentSummary(){let m=rows().find(r=>r.member_id===$('payMember').value);selectedPay=$('payMember').value;let a=$('payAction').value,p=planFor(m?.plan),renew=a==='Renew membership';
 let valid=m&&((a==='Confirm pending payment'&&m.payment_status==='Pending'&&status(m)==='Active')||(renew&&m.payment_status==='Paid'&&p));
 $('paySummary').innerHTML=m?'<strong>'+esc(m.name)+'</strong><dl class="detail-grid"><div><dt>Plan</dt><dd>'+esc(m.plan)+'</dd></div><div><dt>Current membership amount</dt><dd>'+money(m.fee)+'</dd></div><div><dt>Current expiry</dt><dd>'+esc(m.expiry_date)+'</dd></div><div><dt>Payment</dt><dd>'+payBadge(m)+'</dd></div></dl>'+(renew?(p?'<div class="plan-quote"><strong>Renewal quote: '+money(p.fee)+'</strong><p>'+p.months+' calendar month(s) · Current plan revision '+p.revision+'. Existing receipts stay unchanged.</p></div>':'<p class="muted">This plan is disabled. Re-enable it before renewing.</p>'):''):'<p class="muted">Choose a member to view the current plan and expiry.</p>';
 $('payForm').querySelector('button[type=submit]').disabled=!valid||!online||busy;
}
async function execute(key,body){
 if(busy||!online)return;busy=true;msg('Running '+key+' locally…');document.querySelectorAll('#page button').forEach(b=>b.disabled=true);
 try{let r=await api('/api/actions/'+key,body);last[key]={...r,at:new Date().toLocaleTimeString()};msg(r.message||'Workflow completed.');await refresh(false);if(key==='register'&&r.member)location.hash='#/members/'+encodeURIComponent(r.member.member_id);}
 catch(e){msg(e.message,true);try{await refresh(false)}catch{}}
 finally{busy=false;render()}
}
function exportCsv(){let cols=['member_id','name','demo_suffix','plan','fee','start_date','expiry_date','payment_status'];let csv=[cols.join(','),...rows().map(r=>cols.map(k=>{let v=String(r[k]??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}).join(','))].join('\n');let u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=u;a.download='gymnex-stage7-members-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),500);msg('Current demo member snapshot exported.')}

// STAGE 11C ANALYTICS DASHBOARD

function analytics(){
    const original = legacyAnalytics();

    const dashboard = `
      <section class="gx11-dashboard">
        <div class="gx11-heading">
          <div>
            <h2>Business performance</h2>
            <p class="muted">
              Verified demo transactions and attendance
            </p>
          </div>
          <span id="gx11Period" class="gx11-period">Reporting period</span>
        </div>

        
        <form id="gx11FilterForm" class="gx11-filters">
          <div class="gx11-presets"
               aria-label="Reporting period">
            ${[
                ['today','Today'],
                ['7','Last 7 days'],
                ['30','Last 30 days'],
                ['90','Last 90 days'],
                ['month','This month'],
                ['custom','Custom']
            ].map(([value,label]) =>
                `<button type="button"
                    class="gx11-preset"
                    data-gx11-period="${value}"
                    aria-pressed="false">
                    ${label}
                </button>`
            ).join('')}
          </div>

          <div class="gx11-date-grid">
            <label class="field">
              Start date
              <input type="date"
                     id="gx11Start" required>
            </label>

            <label class="field">
              End date
              <input type="date"
                     id="gx11End" required>
            </label>

            <button type="submit"
                    class="gx11-apply">
              Apply date range
            </button>
          </div>

          <p id="gx11FilterStatus"
             role="status"
             class="muted"></p>
        </form>

        <div id="gx11Content"
             aria-live="polite"
             aria-busy="true">
          <section class="panel">
            <p class="muted">Loading analytics...</p>
          </section>
        </div>
      </section>

      <div class="gx11-heading">
        <div>
          <h2>Current membership snapshot</h2>
          <p class="muted">
            Current fictional records, independent of report dates.
          </p>
        </div>
      </div>
    `;

    return original.replace(
        '</header>',
        '</header>' + dashboard
    );
}

function gx11Breakdown(title, data){
    const entries = Object.entries(data || {})
        .map(([name, amount]) => [
            name,
            Math.max(0, Number(amount) || 0)
        ])
        .sort((a,b) => b[1] - a[1]);

    const total = entries.reduce(
        (sum, item) => sum + item[1], 0
    );

    const content = entries.length
        ? entries.map(([name, amount]) => {
            const percent = total
                ? amount / total * 100
                : 0;

            return `
              <div class="gx11-breakdown">
                <div class="gx11-bar-label">
                  <span>${esc(name)}</span>
                  <strong>${money(amount)}</strong>
                </div>
                <div class="gx11-track">
                  <div class="gx11-fill"
                       style="width:${percent}%"></div>
                </div>
                <small class="muted">
                  ${percent.toFixed(1)}%
                </small>
              </div>
            `;
        }).join('')
        : empty('No transactions in this period');

    return panel(title, content);
}


// STAGE 11D.3 REVENUE CHART

let gx11RevenueMode = 'daily';

function gx11RevenueSeries(data,mode){
    const timeline = data.timeline || [];

    const size = Math.max(
        1, Math.ceil(timeline.length / 90)
    );

    const points = [];
    let cumulative = 0;

    for(let i=0;i<timeline.length;i+=size){
        const group = timeline.slice(i,i+size);

        const amount = group.reduce(
            (sum,row) =>
                sum + (Number(row.revenue_inr)||0),
            0
        );

        cumulative += amount;

        points.push({
            label: group.length===1
                ? group[0].date
                : group[0].date + ' to ' +
                  group[group.length-1].date,
            date: group[group.length-1].date,
            value: mode==='cumulative'
                ? cumulative
                : amount
        });
    }

    return points;
}

function gx11RevenueChart(data){
    const points = gx11RevenueSeries(
        data,gx11RevenueMode
    );

    const total = Number(
        data.revenue.total_inr
    ) || 0;

    const controls = `
      <div class="gx11-chart-toolbar">
        <div>
          <span class="muted">
            Confirmed demo transactions
          </span>
          <h2 class="gx11-chart-total">
            ${money(total)}
          </h2>
        </div>

        <div class="gx11-chart-switch">
          ${[
              ['daily','Period amounts'],
              ['cumulative','Cumulative']
          ].map(([value,label])=>`
            <button type="button"
                class="gx11-preset ${
                    gx11RevenueMode===value
                    ? 'selected':''
                }"
                data-gx11-revenue="${value}"
                aria-pressed="${
                    gx11RevenueMode===value
                }">
              ${label}
            </button>
          `).join('')}
        </div>
      </div>
    `;

    if(!points.length || total===0){
        return controls +
            empty('No recorded revenue in this period');
    }

    const W=800,H=280;
    const L=92,R=22,T=20,B=42;
    const cw=W-L-R;
    const ch=H-T-B;

    const peak=Math.max(
        1,...points.map(p=>p.value)
    );

    const unit=Math.pow(
        10,Math.floor(Math.log10(peak))
    );

    const max=Math.ceil(peak/unit)*unit;

    const x=i=>L+(
        points.length===1
        ? cw/2
        : i*cw/(points.length-1)
    );

    const y=v=>T+ch-(v/max)*ch;

    const line=points.map(
        (p,i)=>
            `${i===0?'M':'L'}${x(i)} ${y(p.value)}`
    ).join(' ');

    const area=line+
        ` L${x(points.length-1)} ${T+ch}`+
        ` L${x(0)} ${T+ch} Z`;

    const grid=Array.from({length:5},(_,i)=>{
        const value=max*(4-i)/4;
        const yy=y(value);

        return `
          <line x1="${L}" y1="${yy}"
                x2="${W-R}" y2="${yy}"
                class="gx11-chart-grid"/>
          <text x="${L-10}" y="${yy+4}"
                text-anchor="end"
                class="gx11-chart-label gx11-axis-value">
            <tspan class="gx11-axis-full">${esc(money(value))}</tspan>
            <tspan class="gx11-axis-compact">${esc(
                money(value).length > 6
                ? new Intl.NumberFormat('en-IN',{
                    style:'currency',
                    currency:'INR',
                    notation:'compact',
                    maximumFractionDigits:2
                }).format(value)
                : money(value)
            )}</tspan>
          </text>
        `;
    }).join('');

    const labels=[...new Set([
        0,
        Math.floor((points.length-1)/2),
        points.length-1
    ])].map(i=>`
        <text x="${x(i)}" y="${H-12}"
              text-anchor="${
                  points.length===1?'middle':
                  i===0?'start':
                  i===points.length-1?'end':'middle'
              }"
              class="gx11-chart-label">
          ${esc(points[i].date)}
        </text>
    `).join('');

    const dots=points.map((p,i)=>`
      <circle cx="${x(i)}"
              cy="${y(p.value)}"
              r="4"
              class="gx11-chart-dot ${p.value===0?'gx11-zero-dot':''}"
              tabindex="0"
              data-gx11-point="${i}"
              aria-label="${
                  esc(p.label+' '+money(p.value))
              }">
        <title>
          ${esc(p.label)}: ${esc(money(p.value))}
        </title>
      </circle>
    `).join('');

    return controls+`
      <svg viewBox="0 0 ${W} ${H}"
           class="gx11-revenue-svg"
           role="group"
           aria-label="Revenue performance chart">

        ${grid}

        <path d="${area}"
              class="gx11-chart-area"/>

        <path d="${line}"
              class="gx11-chart-line"/>

        ${dots}
        ${labels}
      </svg>

      <div id="gx11RevenueTooltip"
           class="gx11-chart-tooltip"
           aria-live="polite">
        Hover or focus a point to view its amount.
      </div>

      <p class="muted gx11-chart-note">
        ${
            gx11RevenueMode==='cumulative'
            ? 'Running total within selected dates.'
            : 'Recorded amounts within each interval.'
        }
        ${
            (data.timeline||[]).length>90
            ? 'Long periods are grouped into intervals.'
            : 'Daily reporting intervals.'
        }
        Simulated amounts only.
      </p>
    `;
}

function gx11BindRevenue(data){
    const target=$('gx11RevenuePanel');

    if(!target || !owner()) return;

    target.querySelectorAll(
        '[data-gx11-revenue]'
    ).forEach(b=>{
        b.onclick=()=>{
            gx11RevenueMode=b.dataset.gx11Revenue;
            target.innerHTML=gx11RevenueChart(data);
            gx11BindRevenue(data);
            target.querySelector(
                '[data-gx11-revenue="'+
                gx11RevenueMode+'"]'
            )?.focus();
        };
    });

    const points=gx11RevenueSeries(
        data,gx11RevenueMode
    );

    target.querySelectorAll(
        '[data-gx11-point]'
    ).forEach(dot=>{
        const show=()=>{
            const p=points[
                Number(dot.dataset.gx11Point)
            ];

            const tooltip=$('gx11RevenueTooltip');

            if(p && tooltip){
                tooltip.textContent=
                    p.label+' | '+money(p.value);
            }
        };

        dot.onmouseenter=show;
        dot.onfocus=show;
        dot.onclick=show;
    });
}



// STAGE 11D.4 ATTENDANCE CHARTS

function gx11AttendanceSeries(data){
    const timeline = data.timeline || [];

    const size = Math.max(
        1, Math.ceil(timeline.length / 60)
    );

    const points = [];

    for(let i=0;i<timeline.length;i+=size){
        const group=timeline.slice(i,i+size);

        points.push({
            label:group.length===1
                ? group[0].date
                : group[0].date+' to '+
                  group[group.length-1].date,

            short:group[group.length-1].date,

            value:group.reduce(
                (sum,row)=>
                    sum+Math.max(
                        0,Number(row.checkins)||0
                    ),0
            )
        });
    }

    return points;
}

function gx11HourlySeries(data){
    const hourly=data.attendance.hourly||[];

    return Array.from({length:24},(_,hour)=>{
        const row=hourly.find(
            item=>Number(item.hour)===hour
        );

        const label=String(hour)
            .padStart(2,'0')+':00';

        return {
            label:label+'–'+
                String(hour).padStart(2,'0')+':59',
            short:label,
            value:Math.max(
                0,Number(row?.checkins)||0
            )
        };
    });
}

function gx11AttendanceBars(points,id){
    const total=points.reduce(
        (sum,p)=>sum+p.value,0
    );

    if(!points.length || total===0){
        return empty(
            'No attendance recorded in this period'
        );
    }

    const W=760,H=245;
    const L=45,R=25,T=22,B=42;
    const cw=W-L-R;
    const ch=H-T-B;

    const max=Math.max(
        1,...points.map(p=>p.value)
    );

    const ticks=Math.min(4,max);
    const step=cw/points.length;
    const width=Math.min(35,step*.72);

    const y=v=>T+ch-(v/max)*ch;

    const grid=Array.from(
        {length:ticks+1},(_,i)=>{
            const value=Math.round(max*i/ticks);
            const yy=y(value);

            return `
              <line x1="${L}" y1="${yy}"
                    x2="${W-R}" y2="${yy}"
                    class="gx11-chart-grid"/>

              <text x="${L-9}" y="${yy+4}"
                    text-anchor="end"
                    class="gx11-chart-label gx11-axis-value">
                <tspan class="gx11-axis-full">${value}</tspan>
                <tspan class="gx11-axis-compact">${
                    value >= 100
                    ? esc(new Intl.NumberFormat('en-IN',{
                        notation:'compact',
                        maximumFractionDigits:1
                    }).format(value))
                    : value
                }</tspan>
              </text>
            `;
        }
    ).join('');

    const bars=points.map((p,i)=>{
        const height=p.value/max*ch;

        const x=L+i*step+(step-width)/2;

        return `
          <rect x="${x}"
                y="${T+ch-Math.max(1,height)}"
                width="${width}"
                height="${Math.max(1,height)}"
                rx="2"
                class="gx11-attendance-bar ${
                    p.value===0?'zero':''
                }"
                tabindex="0"
                data-gx11-att-point="${i}"
                aria-label="${
                    esc(p.label+': '+p.value+' visits')
                }">

            <title>
              ${esc(p.label)}: ${p.value} visits
            </title>

          </rect>
        `;
    }).join('');

    const indexes=points.length===24
        ? [0,6,12,18,23]
        : [...new Set([
            0,
            Math.floor((points.length-1)/2),
            points.length-1
        ])];

    const labels=indexes.map(i=>`
      <text x="${L+(i+.5)*step}"
            y="${H-12}"
            text-anchor="${
                points.length===1?'middle':
                i===0?'start':
                i===points.length-1?'end':'middle'
            }"
            class="gx11-chart-label">
        ${esc(points[i].short)}
      </text>
    `).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}"
           class="gx11-attendance-svg"
           role="group"
           aria-label="Attendance distribution">
        ${grid}
        ${bars}
        ${labels}
      </svg>

      <div id="${id}"
           class="gx11-chart-tooltip"
           aria-live="polite">
        Hover or focus a bar to view check-ins.
      </div>
    `;
}

function gx11AttendanceCharts(data){
    const a=data.attendance;

    const daily=gx11AttendanceSeries(data);
    const hourly=gx11HourlySeries(data);

    return `
      <div class="gx11-heading">
        <div>
          <h2>Attendance intelligence</h2>
          <p class="muted">
            Recorded visits within selected dates
          </p>
        </div>
      </div>

      <div class="gx11-attendance-summary">

        ${metric(
            'Total check-ins',
            a.total_checkins,
            'Selected reporting period',
            true
        )}

        ${metric(
            'Unique visitors',
            a.unique_members,
            'Distinct members'
        )}

        ${metric(
            'Daily average',
            a.average_daily_checkins,
            'Visits per calendar day'
        )}

        ${metric(
            'Busiest recorded hour',
            a.peak_hour==null
                ? 'No data'
                : String(a.peak_hour)
                    .padStart(2,'0')+':00',
            'Recorded history only'
        )}

      </div>

      <div class="gx11-two-grid">

        <section class="panel"
                 id="gx11DailyAttendance">

          <h2>Attendance history</h2>

          <p class="muted gx11-chart-note">
            ${
                (data.timeline||[]).length>60
                ? 'Visits grouped into intervals.'
                : 'Recorded check-ins per day.'
            }
          </p>

          ${gx11AttendanceBars(
              daily,'gx11DailyTooltip'
          )}

        </section>

        <section class="panel"
                 id="gx11HourlyAttendance">

          <h2>Hourly attendance</h2>

          <p class="muted gx11-chart-note">
            Visits by local hour · Asia/Kolkata
          </p>

          ${gx11AttendanceBars(
              hourly,'gx11HourlyTooltip'
          )}

        </section>

      </div>

      <p class="muted gx11-chart-note">
        Recorded attendance describes historical
        check-ins, not predicted gym traffic.
        Limited history may not represent normal
        attendance patterns.
      </p>
    `;
}

function gx11BindAttendanceCharts(data){
    const groups=[
        [
            'gx11DailyAttendance',
            'gx11DailyTooltip',
            gx11AttendanceSeries(data)
        ],
        [
            'gx11HourlyAttendance',
            'gx11HourlyTooltip',
            gx11HourlySeries(data)
        ]
    ];

    groups.forEach(([id,tooltipId,points])=>{
        const target=$(id);

        if(!target || !owner()) return;

        target.querySelectorAll(
            '[data-gx11-att-point]'
        ).forEach(bar=>{
            const show=()=>{
                const p=points[
                    Number(bar.dataset.gx11AttPoint)
                ];

                const tooltip=$(tooltipId);

                if(p && tooltip){
                    tooltip.textContent=
                        p.label+' | '+p.value+
                        (p.value===1
                            ? ' check-in'
                            : ' check-ins');
                }
            };

            bar.onmouseenter=show;
            bar.onfocus=show;
            bar.onclick=show;
        });
    });
}



// STAGE 11D.5 MONTHLY ANALYTICS

function gx11MonthlySeries(data){
    const months = new Map();

    for(const row of data.timeline || []){
        const month = row.date.slice(0,7);

        if(!months.has(month)){
            months.set(month,{
                month,
                revenue:0,
                visits:0,
                days:0,
                start:row.date,
                end:row.date
            });
        }

        const item=months.get(month);

        item.revenue+=Number(row.revenue_inr)||0;
        item.visits+=Number(row.checkins)||0;
        item.days++;
        item.end=row.date;
    }

    return [...months.values()].map(item=>{
        const [year,month]=item.month
            .split('-').map(Number);

        const daysInMonth=new Date(
            Date.UTC(year,month,0)
        ).getUTCDate();

        return {
            ...item,
            partial:item.days!==daysInMonth
        };
    });
}

function gx11MonthLabel(month){
    return new Intl.DateTimeFormat('en-IN',{
        month:'short',
        year:'numeric',
        timeZone:'UTC'
    }).format(
        new Date(month+'-01T00:00:00Z')
    );
}

function gx11MonthlyChart(months,key,id){
    const revenue=key==='revenue';

    const format=value=>revenue
        ? money(value)
        : String(value);

    const max=Math.max(
        1,...months.map(m=>m[key])
    );

    if(!months.some(m=>m[key]>0)){
        return empty(
            revenue
            ? 'No recorded revenue in this period'
            : 'No recorded attendance in this period'
        );
    }

    const bars=months.map(m=>{
        const percent=m[key]/max*100;

        const label=gx11MonthLabel(m.month);

        const detail=label+' | '+
            format(m[key])+
            (revenue?'':' check-ins')+
            (m.partial?' | Partial month':'');

        return `
          <button type="button"
                  class="gx11-month-column"
                  data-gx11-month-value="${esc(detail)}"
                  aria-label="${esc(detail)}"
                  title="${esc(detail)}">

            <span class="gx11-month-amount">
              ${esc(format(m[key]))}
            </span>

            <span class="gx11-month-track">
              <span class="gx11-month-fill"
                    style="height:${percent}%">
              </span>
            </span>

            <span class="gx11-month-label">
              ${esc(label)}
              ${m.partial?'*':''}
            </span>

          </button>
        `;
    }).join('');

    return `
      <div class="gx11-month-scroll">
        <div class="gx11-month-bars"
             style="min-width:${
                 Math.max(280,months.length*85)
             }px">
          ${bars}
        </div>
      </div>

      <div id="${id}"
           class="gx11-chart-tooltip"
           aria-live="polite">
        Hover, tap or focus a month.
      </div>
    `;
}

function gx11MonthComparison(months,key){
    if(months.length<2){
        return 'Select at least two complete months.';
    }

    const previous=months[months.length-2];
    const current=months[months.length-1];

    if(previous.partial || current.partial){
        return 'Comparison unavailable: partial month.';
    }

    const before=previous[key];
    const after=current[key];

    if(before===0){
        return after===0
            ? 'No recorded activity in either month.'
            : 'New activity from a zero baseline.';
    }

    const change=(after-before)/before*100;

    return (change>0?'+':'')+
        change.toFixed(1)+'% versus '+
        gx11MonthLabel(previous.month);
}

function gx11MonthlyAnalytics(data){
    const months=gx11MonthlySeries(data);

    const rows=months.map(m=>`
      <tr>
        <td>${esc(gx11MonthLabel(m.month))}</td>
        <td>${money(m.revenue)}</td>
        <td>${esc(m.visits)}</td>
        <td>${esc(m.days)}</td>
        <td>${m.partial?'Partial':'Full'}</td>
      </tr>
    `).join('');

    return `
      <section class="gx11-monthly-section">

        <div class="gx11-heading">
          <div>
            <h2>Monthly performance</h2>
            <p class="muted">
              Monthly totals within selected dates
            </p>
          </div>
        </div>

        <div class="gx11-two-grid">

          <section class="panel"
                   id="gx11MonthlyRevenue">

            <h2>Monthly recorded revenue</h2>

            <p class="gx11-chart-total">
              ${money(data.revenue.total_inr)}
            </p>

            <p class="muted">
              ${esc(gx11MonthComparison(
                  months,'revenue'
              ))}
            </p>

            ${gx11MonthlyChart(
                months,
                'revenue',
                'gx11MonthlyRevenueTip'
            )}

          </section>

          <section class="panel"
                   id="gx11MonthlyAttendance">

            <h2>Monthly attendance</h2>

            <p class="gx11-chart-total">
              ${esc(data.attendance.total_checkins)}
            </p>

            <p class="muted">
              ${esc(gx11MonthComparison(
                  months,'visits'
              ))}
            </p>

            ${gx11MonthlyChart(
                months,
                'visits',
                'gx11MonthlyAttendanceTip'
            )}

          </section>

        </div>

        <section class="panel">

          <h2>Monthly breakdown</h2>

          <p class="gx11-mobile-table-hint">
            Swipe left or right to view all columns.
          </p>
          <div class="gx11-month-table-wrap"
               tabindex="0"
               role="region"
               aria-label="Monthly performance table. Scroll horizontally to view all columns.">
            <table class="gx11-month-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Demo revenue</th>
                  <th>Check-ins</th>
                  <th>Days included</th>
                  <th>Coverage</th>
                </tr>
              </thead>

              <tbody>${rows}</tbody>

              <tfoot>
                <tr>
                  <th>Total</th>
                  <th>${money(
                      data.revenue.total_inr
                  )}</th>
                  <th>${esc(
                      data.attendance.total_checkins
                  )}</th>
                  <th>${esc(data.period.days)}</th>
                  <th>Selected period</th>
                </tr>
              </tfoot>
            </table>
          </div>

          <p class="muted gx11-chart-note">
            * Partial month: the selected date range
            does not include every calendar day.
            Comparisons require two complete months.
            Revenue represents simulated ledger
            amounts, not collected money.
          </p>

        </section>

      </section>
    `;
}

function gx11BindMonthlyAnalytics(){
    const groups=[
        [
            'gx11MonthlyRevenue',
            'gx11MonthlyRevenueTip'
        ],
        [
            'gx11MonthlyAttendance',
            'gx11MonthlyAttendanceTip'
        ]
    ];

    groups.forEach(([id,tipId])=>{
        const target=$(id);

        if(!target || !owner()) return;

        target.querySelectorAll(
            '[data-gx11-month-value]'
        ).forEach(bar=>{
            const show=()=>{
                const tip=$(tipId);

                if(tip){
                    tip.textContent=
                        bar.dataset.gx11MonthValue;
                }
            };

            bar.onmouseenter=show;
            bar.onfocus=show;
            bar.onclick=show;
        });
    });
}




// STAGE 11E.1B EXPORT CONTROLS



// STAGE 11E.3 PRINTABLE REPORT

let gx11PrintCleanup = null;

function gx11PrintTable(headers,rows){
    const values = rows.length
        ? rows
        : [['No recorded data',
            ...Array(headers.length-1).fill('')]];

    return `
      <table>
        <thead>
          <tr>
            ${headers.map(h=>
                `<th scope="col">${esc(String(h))}</th>`
            ).join('')}
          </tr>
        </thead>

        <tbody>
          ${values.map(row=>`
            <tr>
              ${row.map(value=>
                  `<td>${esc(String(value))}</td>`
              ).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
}

function gx11PrintMarkup(data){
    const r=data.revenue;
    const a=data.attendance;
    const p=data.plans;
    const q=data.quality;

    const metrics=[
        ['Recorded demo revenue',money(r.total_inr)],
        ['Verified transactions',r.transactions],
        ['Membership renewals',r.renewals],
        ['Average transaction',money(r.average_transaction_inr)],
        ['Attendance check-ins',a.total_checkins],
        ['Unique visitors',a.unique_members]
    ];

    const revenueRows=[
        ...Object.entries(r.by_plan||{}).map(
            ([label,value])=>[
                'Membership plan',label,money(value)
            ]
        ),
        ...Object.entries(r.by_action||{}).map(
            ([label,value])=>[
                'Operation',label,money(value)
            ]
        )
    ];

    const monthRows=gx11MonthlySeries(data).map(m=>[
        gx11MonthLabel(m.month),
        money(m.revenue),
        m.visits,
        m.days,
        m.partial?'Partial':'Full'
    ]);

    const hourly=new Map(
        (a.hourly||[]).map(row=>[
            Number(row.hour),
            Number(row.checkins)||0
        ])
    );

    const hours=Array.from(
        {length:12},(_,i)=>[
            String(i).padStart(2,'0')+':00',
            hourly.get(i)||0,
            String(i+12).padStart(2,'0')+':00',
            hourly.get(i+12)||0
        ]
    );

    return `
      <header class="gx11-print-header">
        <h1>GYMNEX</h1>
        <h2>Printable Business Report</h2>

        <p>
          ${esc(data.period.start)} to
          ${esc(data.period.end)}
          · ${esc(data.period.days)} days
          · ${esc(data.timezone)}
        </p>

        <strong class="gx11-print-disclaimer">
          DEMO ONLY — NOT PROOF OF REAL REVENUE
        </strong>
      </header>

      <section>
        <h2>Executive summary</h2>

        <div class="gx11-print-metrics">
          ${metrics.map(([label,value])=>`
            <div class="gx11-print-metric">
              <span>${esc(label)}</span>
              <strong>${esc(String(value))}</strong>
            </div>
          `).join('')}
        </div>
      </section>

      <section>
        <h2>Revenue breakdown</h2>

        ${gx11PrintTable(
            ['Category','Label','Demo amount'],
            revenueRows
        )}

        <p class="gx11-print-note">
          Both categories describe the same recorded
          revenue and must not be added together.
        </p>
      </section>

      <section>
        <h2>Monthly performance</h2>

        ${gx11PrintTable(
            ['Month','Demo revenue','Visits','Days','Coverage'],
            monthRows
        )}

        <p class="gx11-print-note">
          Partial months do not contain every calendar day.
        </p>
      </section>

      <section class="gx11-print-attendance">
        <h2>Attendance distribution</h2>

        <p>
          Daily average:
          ${esc(String(a.average_daily_checkins))}
          | Busiest recorded hour:
          ${
              a.peak_hour==null
              ? 'No data'
              : esc(String(a.peak_hour)
                  .padStart(2,'0')+':00')
          }
        </p>

        ${gx11PrintTable(
            ['Hour','Check-ins','Hour','Check-ins'],
            hours
        )}
      </section>

      <section>
        <h2>Current plan catalog</h2>

        <p>
          Active plans: ${esc(String(p.active_plans))}
          | Historical revisions:
          ${esc(String(p.historical_versions))}
        </p>

        <p class="gx11-print-note">
          Current catalog statistics are independent
          of the reporting period.
        </p>
      </section>

      <section>
        <h2>Data quality and limitations</h2>

        <p>
          Invalid confirmed payments:
          ${esc(String(q.invalid_confirmed_payments))}
          | Invalid attendance records:
          ${esc(String(q.invalid_attendance_records))}
        </p>

        <p>
          All amounts are simulated. No real money was
          collected. Historical membership retention is
          unavailable. Limited attendance records do not
          establish typical gym traffic.
        </p>
      </section>

      <footer>
        GYMNEX · Local demo workspace
      </footer>
    `;
}

function gx11OpenPrintReport(data,current){
    if(!current()) return;

    if(gx11PrintCleanup){
        gx11PrintCleanup();
    }

    const report=document.createElement('article');

    report.id='gx11PrintDocument';

    report.innerHTML=gx11PrintMarkup(data);

    const beforePrint=()=>{
        if(!current()) cleanup();
    };

    const cleanup=()=>{
        report.remove();

        document.body.classList.remove(
            'gx11-printing'
        );

        window.removeEventListener(
            'beforeprint',beforePrint
        );

        window.removeEventListener(
            'afterprint',cleanup
        );

        window.removeEventListener(
            'hashchange',cleanup
        );

        if(gx11PrintCleanup===cleanup){
            gx11PrintCleanup=null;
        }
    };

    gx11PrintCleanup=cleanup;

    document.body.appendChild(report);

    document.body.classList.add(
        'gx11-printing'
    );

    window.addEventListener(
        'beforeprint',beforePrint
    );

    window.addEventListener(
        'afterprint',cleanup
    );

    window.addEventListener(
        'hashchange',cleanup
    );

    try {
        window.print();

    } catch(error){
        cleanup();

        const status=$('gx11ExportStatus');

        if(status){
            status.textContent=
                'Print unavailable: '+error.message;
        }
    }
}


function gx11ExportPanel(data){
    const formats = [
        ['daily','Daily performance'],
        ['monthly','Monthly performance'],
        ['revenue','Revenue breakdown'],
        ['attendance','Attendance breakdown']
    ];

    return `
      <section class="panel gx11-export-panel">
        <div class="gx11-export-heading">
          <div>
            <h2>Export reports</h2>
            <p class="muted">
              ${esc(data.period.start)} to
              ${esc(data.period.end)}
            </p>
          </div>
          <div class="gx11-report-actions">
              <button type="button"
                class="gx11-export-pdf"
                data-gx11-export="pdf">
              Download PDF report
            </button>
              <button type="button"
                  id="gx11PrintButton"
                  class="gx11-print-button">
                Print report
              </button>
            </div>
        </div>

        <div class="gx11-export-grid">
          ${formats.map(([kind,label])=>`
            <button type="button"
                class="gx11-export-button"
                data-gx11-export="${kind}">
              <span>${label}</span>
              <small>Download CSV</small>
            </button>
          `).join('')}
        </div>

        <p id="gx11ExportStatus"
           role="status"
           aria-live="polite"
           class="gx11-export-status muted">
          Exports contain demo records for the
          applied reporting period.
        </p>
      </section>
    `;
}

function gx11BindExports(data){
    const target = $('gx11Content');

    if(!target || !owner()) return;

    const buttons = [...target.querySelectorAll(
        '[data-gx11-export]'
    )];

    const current = () =>
        owner() &&
        route()[0] === 'analytics' &&
        $('gx11Content') === target &&
        gx11LatestData === data;

    const printButton=$('gx11PrintButton');

    if(printButton){
        printButton.onclick=()=>{
            gx11OpenPrintReport(data,current);
        };
    }

    buttons.forEach(button=>{
        button.onclick = async()=>{
            if(!current()) return;

            const kind = button.dataset.gx11Export;

            if(!['daily','monthly','revenue','attendance','pdf']
                .includes(kind)) return;

            const {start,end} = data.period;
            const status = $('gx11ExportStatus');

            buttons.forEach(b=>b.disabled=true);

            const isPDF = kind === 'pdf';

            status.textContent = isPDF
                ? 'Preparing PDF report...'
                : 'Preparing CSV...';

            try {
                const qs = new URLSearchParams(
                    isPDF
                        ? {start,end}
                        : {kind,start,end}
                );

                const response = await GXDemo.request(
                    (
                        isPDF
                        ? '/api/analytics/pdf?'
                        : '/api/analytics/export?'
                    ) + qs,
                    {
                        cache:'no-store',
                        credentials:'same-origin'
                    }
                );

                if(!current()) return;

                if(response.status===401){
                    showLogin(
                        'Choose a demo role.'
                    );
                    return;
                }

                if(!response.ok){
                    let message='Export request failed.';

                    try {
                        const error=await response.json();
                        message=error.error||message;
                    } catch {}

                    throw new Error(message);
                }

                const type=response.headers.get(
                    'content-type'
                )||'';

                const expectedType = isPDF
                    ? 'application/pdf'
                    : 'text/csv';

                if(type.split(';')[0].trim()
                    .toLowerCase() !== expectedType){
                    throw new Error(
                        'Unexpected export response.'
                    );
                }

                const blob=await response.blob();

                if(!current()) return;

                if(!blob.size){
                    throw new Error('Empty export response.');
                }

                const url=URL.createObjectURL(blob);
                const link=document.createElement('a');

                link.href=url;

                link.download = isPDF
                    ? 'gymnex-business-report-'+start+
                      '-to-'+end+'.pdf'
                    : 'gymnex-'+kind+'-'+start+
                      '-to-'+end+'.csv';

                document.body.appendChild(link);

                try {
                    link.click();
                } finally {
                    link.remove();

                    setTimeout(
                        ()=>URL.revokeObjectURL(url),
                        10000
                    );
                }

                status.textContent = isPDF
                    ? 'PDF prepared. Download requested.'
                    : 'CSV prepared. Download requested.';

            } catch(error){
                if(current()){
                    status.textContent=
                        'Export failed: '+error.message;
                }
            } finally {
                if(current()){
                    buttons.forEach(
                        b=>b.disabled=false
                    );
                }
            }
        };
    });
}


function gx11Render(data){
    const r = data.revenue;
    const a = data.attendance;
    const p = data.plans;
    const q = data.quality;

    const kpis = [
        metric(
            'Recorded demo revenue',
            money(r.total_inr),
            'Confirmed ledger amounts',
            true
        ),
        metric(
            'Verified transactions',
            r.transactions,
            'Selected reporting period'
        ),
        metric(
            'Membership renewals',
            r.renewals,
            'Confirmed renewal operations'
        ),
        metric(
            'Average transaction',
            money(r.average_transaction_inr),
            'Per confirmed transaction'
        ),
        metric(
            'Active plans',
            p.active_plans,
            'Current plan catalog'
        ),
        metric(
            'Plan revisions',
            p.historical_versions,
            'Stored catalog versions'
        )
    ];

    const quality = `
      <div class="gx11-quality">
        <span>Invalid confirmed payments</span>
        <strong>
          ${esc(q.invalid_confirmed_payments)}
        </strong>
      </div>
      <div class="gx11-quality">
        <span>Invalid attendance records</span>
        <strong>
          ${esc(q.invalid_attendance_records)}
        </strong>
      </div>
      <p class="muted">
        Revenue represents simulated ledger amounts,
        not collected money.
      </p>
      <p class="muted">
        Historical membership retention is not
        available yet.
      </p>
    `;

    return `
      <p class="gx11-range">
        ${esc(data.period.start)} to
        ${esc(data.period.end)}
        · ${esc(data.period.days)} days
        · ${esc(data.timezone)}
      </p>

      ${gx11ExportPanel(data)}

      <div class="gx11-kpis">
        ${kpis.join('')}
      </div>

      <section class="panel gx11-revenue-panel">
        <h2>Revenue performance</h2>
        <div id="gx11RevenuePanel">
          ${gx11RevenueChart(data)}
        </div>
      </section>


      ${gx11AttendanceCharts(data)}

      ${gx11MonthlyAnalytics(data)}

      <div class="gx11-two-grid">
        ${gx11Breakdown(
            'Transaction breakdown',
            r.by_action
        )}
        ${gx11Breakdown(
            'Recorded amounts by plan',
            r.by_plan
        )}
      </div>

      <div class="gx11-two-grid">
        
        <div class="gx11-quality-wide">${panel('Data quality', quality)}</div>
      </div>
    `;
}


// STAGE 11D DATE FILTERS

let gx11Selection = {
    preset: '30',
    start: '',
    end: ''
};

let gx11Request = 0;
let gx11LatestData = null;

function gx11Today(){return GXDemo.today;}

function gx11ShiftDate(value, days){
    const d = new Date(value + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0,10);
}

function gx11PresetRange(preset){
    const end = gx11Today();

    if(preset === 'today'){
        return {start:end,end};
    }

    if(preset === 'month'){
        return {
            start:end.slice(0,7) + '-01',
            end
        };
    }

    const days = Number(preset);

    if(![7,30,90].includes(days)){
        throw new Error('Unknown date preset.');
    }

    return {
        start:gx11ShiftDate(end,1-days),
        end
    };
}

function gx11ValidRange(start,end){
    const pattern = /^\d{4}-\d{2}-\d{2}$/;

    if(!pattern.test(start) ||
       !pattern.test(end)){
        return 'Select both reporting dates.';
    }

    const a = Date.parse(start + 'T00:00:00Z');
    const b = Date.parse(end + 'T00:00:00Z');

    if(!Number.isFinite(a) ||
       !Number.isFinite(b)){
        return 'Invalid reporting date.';
    }

    if(new Date(a).toISOString().slice(0,10)!==start ||
       new Date(b).toISOString().slice(0,10)!==end){
        return 'Invalid calendar date.';
    }

    if(a>b){
        return 'Start date must not follow end date.';
    }

    if((b-a)/86400000>3660){
        return 'Date range exceeds the supported limit.';
    }

    return '';
}

function gx11SyncFilters(){
    const form = $('gx11FilterForm');
    if(!form) return;

    $('gx11Start').value = gx11Selection.start;
    $('gx11End').value = gx11Selection.end;

    form.querySelectorAll('[data-gx11-period]')
        .forEach(b => {
            const active =
                b.dataset.gx11Period ===
                gx11Selection.preset;

            b.classList.toggle('selected',active);
            b.setAttribute('aria-pressed',String(active));
        });

    const labels = {
        today:'Today',
        '7':'Last 7 days',
        '30':'Last 30 days',
        '90':'Last 90 days',
        month:'This month',
        custom:'Custom range'
    };

    $('gx11Period').textContent =
        labels[gx11Selection.preset];
}

function gx11BindFilters(){
    const form = $('gx11FilterForm');

    if(!form || !owner()) return;

    if(gx11Selection.preset !== 'custom'){
        Object.assign(
            gx11Selection,
            gx11PresetRange(gx11Selection.preset)
        );
    }

    gx11SyncFilters();

    form.querySelectorAll('[data-gx11-period]')
        .forEach(b => {
            b.onclick = () => {
                const preset = b.dataset.gx11Period;

                if(preset === 'custom'){
                    $('gx11Start').focus();
                    return;
                }

                gx11Selection = {
                    preset,
                    ...gx11PresetRange(preset)
                };

                gx11SyncFilters();
                gx11Load();
            };
        });

    form.onsubmit = event => {
        event.preventDefault();

        const start = $('gx11Start').value;
        const end = $('gx11End').value;
        const error = gx11ValidRange(start,end);

        if(error){
            $('gx11FilterStatus').textContent = error;
            return;
        }

        gx11Selection = {
            preset:'custom',
            start,
            end
        };

        gx11SyncFilters();
        gx11Load();
    };

    for(const id of ['gx11Start','gx11End']){
        $(id).onchange = () => {
            $('gx11FilterStatus').textContent =
                'Dates edited. Apply to update the report.';
        };
    }

    gx11Load();
}

async function gx11Load(){
    const target = $('gx11Content');

    if(!target || !owner()) return;

    const request = ++gx11Request;
    const {start,end} = gx11Selection;

    const current = () =>
        request === gx11Request &&
        owner() &&
        $('gx11Content') === target &&
        route()[0] === 'analytics';

    const error = gx11ValidRange(start,end);

    if(error){
        $('gx11FilterStatus').textContent = error;
        return;
    }

    gx11LatestData = null;

    target.setAttribute('aria-busy','true');
    target.innerHTML = panel(
        'Loading analytics',
        '<p class="muted">Fetching selected period...</p>'
    );

    $('gx11FilterStatus').textContent =
        'Loading selected reporting period...';

    try {
        const qs = new URLSearchParams({start,end});

        const data = await api(
            '/api/analytics?' + qs.toString()
        );

        if(!current()) return;

        if(data.status !== 'success' ||
           data.period?.start !== start ||
           data.period?.end !== end){
            throw new Error(
                'Unexpected analytics response.'
            );
        }

        target.innerHTML = gx11Render(data);
        gx11LatestData = data;
        gx11BindExports(data);
        gx11BindRevenue(data);
        gx11BindAttendanceCharts(data);
        gx11BindMonthlyAnalytics();

        $('gx11FilterStatus').textContent =
            'Report updated · ' +
            data.period.days + ' days · Asia/Kolkata';

    } catch(error){
        if(!current()) return;

        target.innerHTML = panel(
            'Analytics unavailable',
            '<p class="muted">' +
            esc(error.message) +
            '</p>' +
            button('Retry','id="gx11Retry"')
        );

        $('gx11FilterStatus').textContent =
            'Report could not be loaded.';

        $('gx11Retry').onclick = gx11Load;

    } finally {
        if(current()){
            target.setAttribute('aria-busy','false');
        }
    }
}

function bind(key,a){
 if(key==='analytics')gx11BindFilters();
 if(key==='attendance')bindAttendance();
 if(key==='members'&&a){loadMemberAttendance(decodeURIComponent(a));if(owner())loadMemberLedger(decodeURIComponent(a));}
 if(key==='ledger')bindLedger();
 if(key==='plans')bindPlans();
 if(key==='members'&&!a){['search','statusFilter','payFilter'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',filterMembers));$('clearFilters').onclick=()=>{$('search').value='';$('statusFilter').value='All';$('payFilter').value='All';filterMembers()};filterMembers()}
 if(key==='register'){
   const quote=()=>{let p=planFor($('plan').value);$('regPlan').textContent=p?.name||'No active plans';$('regFee').textContent=p?money(p.fee):'—';$('regDuration').textContent=p?p.months+' calendar month'+(p.months===1?'':'s'):'';$('regForm').querySelector('button[type=submit]').disabled=!p||!online||busy};
   $('plan').onchange=quote;quote();
   $('regForm').onsubmit=e=>{e.preventDefault();let p=planFor($('plan').value);if(p)execute('register',{alias:$('alias').value,suffix:$('suffix').value,plan:p.name,start:$('start').value,revision:p.revision})}
 }
 if(key==='payments'){
   $('payMember').onchange=()=>{$('payAction').value='';paymentSummary()};paymentSummary();$('payAction').onchange=paymentSummary;
   $('payForm').onsubmit=e=>{e.preventDefault();let m=rows().find(r=>r.member_id===$('payMember').value),a=$('payAction').value,p=planFor(m?.plan);if(m&&a&&(a!=='Renew membership'||p))execute('payment',{member_id:m.member_id,action:a,expiry:m.expiry_date,revision:a==='Renew membership'?p.revision:0})}
 }
 document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>execute(b.dataset.run,{}));
 if($('exportCsv'))$('exportCsv').onclick=exportCsv;
 if(key==='staff'){
   if(!staffLoaded){api('/api/staff').then(r=>{staffEnabled=r.enabled;staffLoaded=true;if(route()[0]==='staff')render()}).catch(e=>msg(e.message,true))}
   $('staffForm').onsubmit=async e=>{e.preventDefault();try{let r=await api('/api/staff',{enable:true});staffEnabled=r.enabled;staffLoaded=true;msg('Staff account enabled.');render()}catch(e){msg(e.message,true)}};
   $('disableStaff').onclick=async()=>{try{let r=await api('/api/staff',{disable:true});staffEnabled=r.enabled;msg('Staff access disabled.');render()}catch(e){msg(e.message,true)}}
 }
}
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginForm').querySelector('button').disabled=true;$('loginMessage').textContent='Opening demo role…';try{let s=await api('/api/login',{role:$('role').value});showWorkspace(s);await refresh()}catch(e){if(!role){$('loginMessage').textContent=e.message;$('loginForm').querySelector('button').disabled=false}}};
$('logout').onclick=async()=>{try{await api('/api/logout',{});showLogin('Choose a fictional role.')}catch(e){msg(e.message,true)}};
$('refresh').onclick=async()=>{if(busy)return;try{await refresh();msg('Current fictional records refreshed.')}catch{}};
window.addEventListener('hashchange',()=>{if(role){toggleMenu(false);render();window.scrollTo({top:0,behavior:'instant'})}});
// Stage 8: local demo attendance. Cards contain an opaque local identifier, not member data.
let attDay='', attCardId='', cardReq=0, historyReq=0, cameraStream=null, cameraGeneration=0;
const attSummary=()=>state?.attendance||{};
const attEligible=m=>status(m)==='Active'&&m.payment_status==='Paid';
const clockTime=v=>String(v||'').slice(11,19)+' IST';
function attendanceDashboard(){
 const s=attSummary();
 return panel('Today’s attendance','<div class="attendance-dashboard"><div><span class="metric-label">Checked in today</span><div class="metric-value accent">'+esc(s.checked_in??'—')+'</div></div><div><span class="metric-label">Eligible memberships</span><div class="metric-value">'+esc(s.eligible??'—')+'</div></div><div>'+link('Open QR check-in','attendance',true)+'</div></div>','Local attendance records · '+today());
}
function attendancePage(id){
 if(id&&rows().some(m=>m.member_id===id))attCardId=id;
 if(!rows().some(m=>m.member_id===attCardId))attCardId='';
 const s=attSummary(), date=(attDay&&attDay<=today())?attDay:today();
 return heading('Attendance & QR check-in','Generate a fictional membership card and enter its QR code. One check-in per member per day.',link('Members','members'))+
 grid([metric('Checked in today',s.checked_in??'—','India time',true),metric('Eligible members',s.eligible??'—','Active and paid'),metric('Total members',rows().length,'Current fictional records'),metric('Members ever checked in',s.unique_ever??'—','Local attendance history')])+
 '<div class="two-grid att-panels">'+
 panel('Check in member','<form id="attForm" class="att-form"><label class="field">QR code<input id="attToken" placeholder="Paste a fictional GYMNEX code" required maxlength="60" autocomplete="off" spellcheck="false"></label><div class="att-actions">'+button('Check in','type="submit" id="attSubmit" '+need(),true)+button('Use camera','type="button" id="attCamera"')+button('Stop camera','type="button" id="attStop" hidden')+'</div><p class="mini-note" id="cameraNote">Use the generated fictional QR code. Camera access is disabled.</p><video id="attVideo" class="att-video" muted playsinline autoplay hidden></video><div id="attFeedback" role="status" class="att-feedback" hidden></div></form><div class="att-rule"><strong>Eligibility</strong><p>Current dates, paid demo membership, and no earlier check-in today. QR cards are identifiers, not proof of identity.</p></div>')+
 panel('Digital member card','<label class="field">Select member<select id="attMember"><option value="">Choose a fictional member</option>'+rows().map(m=>'<option value="'+esc(m.member_id)+'" '+(m.member_id===attCardId?'selected':'')+'>'+esc(m.name+' · '+m.member_id)+'</option>').join('')+'</select></label><div class="att-actions">'+button('Generate / view card','id="attGenerate" '+need(),true)+'</div><div id="attCard" class="att-card-area"><p class="muted">Choose a member to view their reusable local QR card.</p></div>')+'</div>'+
 panel('Check-in activity','<div id="attWeek" class="att-week"><p class="muted">Loading last 7 days…</p></div>','Last seven days, including today.')+
 panel('Daily attendance history','<div class="att-actions att-history-controls"><label class="field">Attendance date<input type="date" id="attDate" value="'+esc(date)+'" max="'+esc(today())+'"></label>'+button('View today','id="attToday"')+(owner()?button('Export daily CSV','id="attCsv" disabled'):'')+'</div><div id="attHistory" aria-live="polite"><p class="muted">Loading records…</p></div>');
}
function attendanceTable(records){
 return records.length?'<div class="table-scroll" tabindex="0" role="region" aria-label="Attendance records"><table><thead><tr><th>Member</th><th>Member ID</th><th>Date</th><th>Check-in time</th><th>Recorded by</th></tr></thead><tbody>'+records.map(r=>'<tr><td><a href="#/members/'+encodeURIComponent(r.member_id)+'">'+esc(r.name)+'</a></td><td class="mono">'+esc(r.member_id)+'</td><td>'+esc(r.day)+'</td><td>'+esc(clockTime(r.checked_at))+'</td><td>'+esc(r.role)+'</td></tr>').join('')+'</tbody></table></div>':empty('No check-ins for this date');
}
function weekChart(week){
 const max=Math.max(1,...week.map(d=>d.count));
 return week.map(d=>'<div class="att-day"><strong>'+d.count+'</strong><div class="att-track"><span style="height:'+(100*d.count/max)+'%"></span></div><span>'+esc(d.day.slice(5))+'</span></div>').join('');
}
function stopCamera(){
 cameraGeneration++;
 if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}
 if($('attVideo')){$('attVideo').srcObject=null;$('attVideo').hidden=true}
 if($('attCamera'))$('attCamera').hidden=false;
 if($('attStop'))$('attStop').hidden=true;
}
async function startCamera(){ $('cameraNote').textContent='Camera disabled in public demo. Generate a fictional card and use its code.'; }
async function loadCard(){
 const area=$('attCard'), id=$('attMember').value, request=++cardReq;
 attCardId=id;
 if(!id){area.innerHTML='<p class="muted">Choose a member first.</p>';return}
 area.innerHTML='<p class="muted">Preparing card…</p>';
 try{
   const c=await api('/api/attendance/card',{member_id:id});
   if(request!==cardReq||area!==$('attCard')||id!==$('attMember').value)return;
   const src='data:image/png;base64,'+c.png;
   area.innerHTML='<div class="digital-card"><div class="card-top"><strong>GYMNEX</strong><span>DEMO MEMBER</span></div><img class="member-qr" alt="QR code for '+esc(c.name)+'" src="'+esc(src)+'" width="264" height="264"><h3>'+esc(c.name)+'</h3><p class="mono">'+esc(c.member_id)+'</p><p>'+esc(c.plan)+' · expires '+esc(c.expiry_date)+'</p>'+badge(c.eligible?'Eligible':'Not eligible',c.eligible?'green':'amber')+'</div><label class="field">QR text code<input id="attCardCode" readonly value="'+esc(c.token)+'"></label><div class="att-actions">'+button('Copy code','type="button" id="attCopy"')+'<a class="button outline" id="attDownload" href="'+esc(src)+'" download="gymnex-demo-qr.png">Save QR PNG</a>'+button('Use this code','type="button" id="attUse"')+'</div>';
   $('attCopy').onclick=async()=>{const el=$('attCardCode');el.select();try{await navigator.clipboard.writeText(c.token);msg('QR text copied.')}catch{msg('Code selected. Copy it with your keyboard.')}};
   $('attUse').onclick=()=>{$('attToken').value=c.token;$('attToken').focus();msg('QR code ready. Select Check in.')};
 }catch(e){if(request===cardReq&&area===$('attCard'))area.textContent=e.message}
}
function dailyCsv(result){
 const cols=['member_id','name','day','checked_at','role'];
 const cell=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 const csv=[cols.join(','),...result.records.map(r=>cols.map(c=>cell(r[c])).join(','))].join('\n');
 const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=u;a.download='gymnex-demo-attendance-'+result.day+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),500);
}
async function loadHistory(){
 const box=$('attHistory'), date=$('attDate').value, request=++historyReq;
 if(!date)return;attDay=date;
 if($('attCsv'))$('attCsv').disabled=true;
 box.innerHTML='<p class="muted">Loading records…</p>';
 try{
   const r=await api('/api/attendance?date='+encodeURIComponent(date));
   if(request!==historyReq||box!==$('attHistory'))return;
   box.innerHTML='<p class="mini-note">'+r.records.length+' check-ins · '+esc(r.day)+'</p>'+attendanceTable(r.records);
   $('attWeek').innerHTML=weekChart(r.week);
   if($('attCsv')){$('attCsv').disabled=false;$('attCsv').onclick=()=>dailyCsv(r)}
 }catch(e){if(request===historyReq&&box===$('attHistory'))box.textContent=e.message}
}
function bindAttendance(){
 $('attMember').onchange=()=>{attCardId=$('attMember').value;++cardReq;$('attCard').innerHTML='<p class="muted">Select Generate / view card.</p>'};
 $('attGenerate').onclick=loadCard;
 $('attDate').onchange=loadHistory;
 $('attToday').onclick=()=>{$('attDate').value=today();loadHistory()};
 $('attCamera').onclick=startCamera;$('attStop').onclick=stopCamera;
 $('attCamera').disabled=true;$('cameraNote').textContent='Camera disabled in public demo. Generate a fictional card and use its code.';
 $('attForm').onsubmit=async e=>{
   e.preventDefault();if(busy)return;const token=$('attToken').value.trim();if(!token)return;
   busy=true;stopCamera();$('attSubmit').disabled=true;msg('Checking membership…');
   try{const r=await api('/api/attendance/checkin',{token});msg(r.message);attDay=today();await refresh(false);busy=false;render()}
   catch(e){msg(e.message,true);if(role&&$('attFeedback')){$('attFeedback').hidden=false;$('attFeedback').textContent=e.message}}
   finally{busy=false;if($('attSubmit'))$('attSubmit').disabled=!online}
 };
 loadHistory();if(attCardId)loadCard();
}
async function loadMemberAttendance(id){
 const box=$('memberAttendance');if(!box)return;
 try{const r=await api('/api/attendance?member='+encodeURIComponent(id));if(box===$('memberAttendance'))box.innerHTML=attendanceTable(r.records)}
 catch(e){if(box===$('memberAttendance'))box.textContent=e.message}
}
window.addEventListener('pagehide',stopCamera);

// Stage 9: owner-only simulated transaction history.
let ledgerFilter={q:'',month:'',action:'',status:'',page:1,member:''},ledgerRequest=0;
const receiptLink=r=>r.status==='confirmed'?'<a class="button outline ledger-receipt" href="#" data-gx-download="/api/ledger/receipt/'+encodeURIComponent(r.reference)+'" download="'+esc(r.reference)+'.pdf">PDF receipt</a>':'<span class="muted">Not issued</span>';
const ledgerStatus=s=>badge(s==='confirmed'?'Verified':s==='rejected'?'Rejected':'Needs review',s==='confirmed'?'green':s==='rejected'?'red':'amber');
const ledgerTime=v=>String(v||'').replace('T',' ').slice(0,19)+' IST';
function ledgerDashboard(){
 const s=state?.ledger||{};
 return panel('Demo transaction history','<div class="attendance-dashboard"><div><span class="metric-label">Recorded this month</span><div class="metric-value accent">'+money(s.month_amount_inr??0)+'</div></div><div><span class="metric-label">Verified operations</span><div class="metric-value">'+esc(s.total_count??0)+'</div></div><div>'+link('Payment history','ledger',true)+'</div></div>','Records in this session · no money collected.');
}
function ledgerMetrics(s){
 return grid([metric('Verified transactions',s.total_count??0,'This session'),metric('Recorded demo amounts',money(s.total_amount_inr??0),'Not collected revenue',true),metric('This month',money(s.month_amount_inr??0),(s.month_count??0)+' verified operations'),metric('Needs review',s.review_count??0,'No receipt issued')]);
}
function ledgerChart(s){
 const months=s.months||[],max=Math.max(1,...months.map(r=>r.amount_inr));
 return '<div class="ledger-months">'+months.map(r=>'<div class="ledger-month"><strong>'+money(r.amount_inr)+'</strong><div class="att-track"><span style="height:'+(100*r.amount_inr/max)+'%"></span></div><span>'+esc(r.month)+'</span><small>'+r.count+' transactions</small></div>').join('')+'</div>';
}
function ledgerTable(list){
 return list.length?'<div class="table-scroll" tabindex="0" role="region" aria-label="Demo transaction history"><table><thead><tr><th>Reference / time</th><th>Member</th><th>Operation</th><th>Attempted amount</th><th>Previous / new expiry</th><th>State</th><th>Receipt</th></tr></thead><tbody>'+list.map(r=>'<tr><td><strong class="mono ledger-ref">'+esc(r.reference)+'</strong><small class="ledger-sub">'+esc(ledgerTime(r.event_time))+'</small></td><td><strong>'+esc(r.member_name)+'</strong><small class="ledger-sub">'+esc(r.member_id+' · '+r.plan)+'</small></td><td>'+esc(r.action)+'</td><td>'+money(r.amount_inr)+'</td><td>'+esc(r.previous_expiry)+'<small class="ledger-sub">'+(r.new_expiry?'→ '+esc(r.new_expiry):'Not verified')+'</small></td><td>'+ledgerStatus(r.status)+(r.note?'<small class="ledger-sub ledger-note">'+esc(r.note)+'</small>':'')+'</td><td>'+receiptLink(r)+'</td></tr>').join('')+'</tbody></table></div>':empty('No matching demo transactions');
}
function ledgerParams(){
 const p=new URLSearchParams();
 for(const [k,v] of Object.entries(ledgerFilter))if(v)p.set(k,String(v));
 return p.toString();
}
function ledgerPage(id){
 if((id||'')!==ledgerFilter.member){ledgerFilter={q:'',month:'',action:'',status:'',page:1,member:id||''}}
 const f=ledgerFilter, opts=(items,value)=>items.map(([k,l])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(l)+'</option>').join('');
 return heading('Payment history & receipts','Verified fictional membership transactions recorded in this session.',link('Demo payments','payments',true))+
 '<div class="notice"><div><strong>Simulation only</strong><p>Earlier paid statuses are not historical payments. A PDF receipt is issued only for a verified demo operation recorded in this session. It never proves real payment.</p></div></div>'+
 '<div id="ledgerMetrics">'+ledgerMetrics(state?.ledger||{})+'</div>'+
 panel('Monthly demo amounts','<div id="ledgerChart">'+ledgerChart(state?.ledger||{})+'</div>','Six months · verified records in this session')+
 panel('Transactions','<form id="ledgerForm" class="ledger-filters"><label class="field">Search<input id="ledgerSearch" type="search" maxlength="100" placeholder="Name, member ID or reference" value="'+esc(f.q)+'"></label><label class="field">Month<input type="month" id="ledgerMonth" value="'+esc(f.month)+'" placeholder="YYYY-MM"></label><label class="field">Operation<select id="ledgerAction">'+opts([['','All operations'],['Confirm pending payment','Confirm pending payment'],['Renew membership','Renew membership']],f.action)+'</select></label><label class="field">State<select id="ledgerStatus">'+opts([['','All states'],['confirmed','Verified'],['review','Needs review'],['rejected','Rejected']],f.status)+'</select></label><div class="att-actions ledger-filter-actions">'+button('Apply filters','type="submit"',true)+button('Clear filters','type="button" id="ledgerClear"')+'<a id="ledgerCsv" class="button outline" href="#" data-gx-download="/api/ledger/export?'+esc(ledgerParams())+'" download="gymnex-demo-transactions.csv">Export CSV</a></div></form>'+(f.member?'<p class="mini-note">Member filter: '+esc(f.member)+' · <a href="#/ledger">Show all</a></p>':'')+'<div id="ledgerResults" aria-live="polite"><p class="muted">Loading local history…</p></div><div id="ledgerPagination" class="att-actions"></div>');
}
async function loadLedger(){
 const box=$('ledgerResults'),request=++ledgerRequest,qs=ledgerParams();
 box.innerHTML='<p class="muted">Loading local history…</p>';
 try{
  const r=await api('/api/ledger?'+qs);
  if(request!==ledgerRequest||box!==$('ledgerResults'))return;
  $('ledgerMetrics').innerHTML=ledgerMetrics(r.summary);$('ledgerChart').innerHTML=ledgerChart(r.summary);
  $('ledgerCsv').dataset.gxDownload='/api/ledger/export?'+qs;
  box.innerHTML=(r.summary.review_count?'<div class="notice"><strong>Unresolved demo operations</strong><p>Review the simulated operation before updating an affected member again. No receipt is issued for uncertain operations.</p></div>':'')+
    '<p class="mini-note">'+r.total+' matching records</p>'+ledgerTable(r.records);
  const pages=Math.max(1,Math.ceil(r.total/r.page_size));
  $('ledgerPagination').innerHTML=button('Previous','id="ledgerPrev" '+(r.page<=1?'disabled':''))+ '<span class="muted">Page '+r.page+' of '+pages+'</span>'+button('Next','id="ledgerNext" '+(r.page>=pages?'disabled':''));
  $('ledgerPrev').onclick=()=>{if(ledgerFilter.page>1){ledgerFilter.page--;loadLedger()}};
  $('ledgerNext').onclick=()=>{if(ledgerFilter.page<pages){ledgerFilter.page++;loadLedger()}};
 }catch(e){if(request===ledgerRequest&&box===$('ledgerResults'))box.textContent=e.message}
}
function bindLedger(){
 $('ledgerForm').onsubmit=e=>{e.preventDefault();ledgerFilter={...ledgerFilter,q:$('ledgerSearch').value.trim(),month:$('ledgerMonth').value,action:$('ledgerAction').value,status:$('ledgerStatus').value,page:1};loadLedger()};
 $('ledgerClear').onclick=()=>{ledgerFilter={q:'',month:'',action:'',status:'',page:1,member:ledgerFilter.member};render()};
 loadLedger();
}
async function loadMemberLedger(id){
 const el=$('memberLedger');if(!el)return;
 try{const r=await api('/api/ledger?member='+encodeURIComponent(id));if(el===$('memberLedger'))el.innerHTML=ledgerTable(r.records.slice(0,5))+link('Full member payment history','ledger/'+encodeURIComponent(id))}
 catch(e){if(el===$('memberLedger'))el.textContent=e.message}
}
function latestReceipt(){
 const r=last.payment?.transaction;
 if(!r||r.status!=='confirmed')return '';
 return panel('Latest verified demo transaction','<div class="ledger-latest"><div><span class="metric-label">Reference</span><h3 class="mono">'+esc(r.reference)+'</h3><p>'+esc(r.member_name+' · '+r.action)+'</p><p class="muted">'+esc(r.previous_expiry)+' → '+esc(r.new_expiry)+'</p></div><div><div class="metric-value accent">'+money(r.amount_inr)+'</div><div class="att-actions">'+receiptLink(r)+link('View history','ledger')+'</div></div></div>','No funds collected. Your record remains available in Payment history.');
}

// Stage 10 owner plan management. Names remain stable, terms are versioned.
let planHistoryRequest=0;
function planPage(name){
 const p=allPlans().find(x=>x.name===name), editing=!!p, create=name==='new';
 const total=allPlans().length,active=activePlans().length;
 const list=allPlans().map(x=>'<section class="panel plan-card"><div class="plan-top"><h2>'+esc(x.name)+'</h2>'+badge(x.active?'Active':'Disabled',x.active?'green':'neutral')+'</div><div class="metric-value accent">'+money(x.fee)+'</div><p class="muted">'+x.months+' calendar month'+(x.months===1?'':'s')+' · Revision '+x.revision+'</p><p>'+rows().filter(m=>m.plan===x.name).length+' current membership records</p>'+link('Manage plan','plans/'+encodeURIComponent(x.name))+'</section>').join('');
 let form=(editing||create)?panel(editing?'Edit '+p.name:'Create membership plan','<form id="planForm"><div class="field-grid"><label class="field">Plan name<input id="planName" maxlength="30" required '+(editing?'readonly':'')+' value="'+esc(p?.name||'')+'" placeholder="e.g. Flex Two Months"></label><label class="field">Duration (calendar months)<input type="number" id="planMonths" min="1" max="24" step="1" required value="'+(p?.months||1)+'"></label><label class="field">Demo plan fee (INR)<input type="number" id="planFee" min="1" max="999999" step="1" required value="'+(p?.fee||'')+'"></label><label class="field">Availability<select id="planActive"><option value="true" '+(!p||p.active?'selected':'')+'>Active</option>'+(editing?'<option value="false" '+(!p.active?'selected':'')+'>Disabled</option>':'')+'</select></label></div><p class="mini-note">Changes create a new revision. Existing pending payments and all previous receipts retain their terms. Renewals use the latest active revision.</p><div class="form-actions">'+link('Cancel','plans')+button(editing?'Save revision':'Create plan','type="submit" '+need(),true)+'</div></form>'):'';
 return heading('Membership plans','Manage fictional fees, durations and availability.',link('Add plan','plans/new',true))+grid([metric('Available plans',active,'Active for registration and renewal',true),metric('Disabled plans',total-active,'Existing records retained'),metric('Membership records',rows().length,'Current demo members')])+form+'<div class="plan-grid">'+list+'</div>'+panel('Pricing revision history','<div id="planRevisions"><p class="muted">Loading revision history…</p></div>','Historical terms are immutable; no money is collected.');
}
function bindPlans(){
 const req=++planHistoryRequest;api('/api/plans').then(data=>{
 if(req!==planHistoryRequest||route()[0]!=='plans'||!$('planRevisions'))return;
 $('planRevisions').innerHTML='<div class="table-scroll"><table><thead><tr><th>Plan</th><th>Revision</th><th>Duration</th><th>Demo fee</th><th>Availability</th><th>Recorded</th></tr></thead><tbody>'+data.versions.map(v=>'<tr><td>'+esc(v.name)+'</td><td>'+v.revision+'</td><td>'+v.months+' months</td><td>'+money(v.fee)+'</td><td>'+badge(v.active?'Active':'Disabled',v.active?'green':'neutral')+'</td><td>'+esc(v.changed_at.replace('T',' '))+'</td></tr>').join('')+'</tbody></table></div>';
 }).catch(e=>msg(e.message,true));
 if($('planForm'))$('planForm').onsubmit=async e=>{e.preventDefault();if(busy||!online)return;
 let n=$('planName').value.trim(),p=allPlans().find(x=>x.name===decodeURIComponent(route()[1]||''));let b=$('planForm').querySelector('button[type=submit]');b.disabled=true;busy=true;
 try{let r=await api('/api/plans',{name:n,months:Number($('planMonths').value),fee:Number($('planFee').value),active:$('planActive').value==='true',revision:p?.revision||0});await refresh(false);msg(r.message);location.hash='#/plans';}
 catch(e){msg(e.message,true);try{await refresh(false)}catch{}}
 finally{busy=false;render()}
 };
}

document.querySelector('.skip-link').addEventListener('click',e=>{e.preventDefault();$('main-content').focus()});
$('resetDemo').onclick=()=>{if(confirm('Reset all fictional changes in this tab?')){history.replaceState(null,'',location.pathname);location.reload()}};
document.addEventListener('click',async e=>{
 const a=e.target.closest('[data-gx-download]');if(!a)return;e.preventDefault();
 try{const r=await GXDemo.request(a.dataset.gxDownload);if(!r.ok)throw Error('Download not available.');const url=URL.createObjectURL(await r.blob()),link=document.createElement('a');link.href=url;link.download=a.download;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}catch(e){msg(e.message,true)}
});
(async()=>{try{let s=await api('/api/session');if(s.role){showWorkspace(s);await refresh()}}catch(e){if(!role)showLogin(e.message)}})();
