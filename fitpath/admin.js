const $=selector=>document.querySelector(selector);
const adminThemeToggle=document.querySelector('#admin-theme-toggle');
function setAdminTheme(theme){const dark=theme==='dark';document.documentElement.dataset.theme=dark?'dark':'light';if(adminThemeToggle){adminThemeToggle.setAttribute('aria-pressed',String(dark));adminThemeToggle.textContent=dark?'Light mode':'Dark mode';}}
setAdminTheme(localStorage.getItem('fitpath-admin-theme')||'light');
adminThemeToggle?.addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';localStorage.setItem('fitpath-admin-theme',theme);setAdminTheme(theme);});
function installInputRules() {
  const ignoredForms = '#auth-form, #login-form, #confirm-form';
  const textSelector = 'input:not([type]), input[type="text"], input[type="search"], textarea';
  const editable = field => field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement;
  const excluded = field => !!field.closest(ignoredForms);
  const kind = field => field.type === 'number' ? 'number' : 'text';
  const cleanNumber = value => {
    const cleaned = String(value).replace(/[^0-9.]/g, '');
    const dot = cleaned.indexOf('.');
    return dot < 0 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '');
  };
  const cleanText = value => String(value).replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '');
  const allowed = (field, value) => kind(field) === 'number'
    ? /^\d*\.?\d*$/.test(value)
    : /^[\p{L}\p{N} ]*$/u.test(value);
  function prepare(field) {
    let wrap = field.parentElement?.classList.contains('input-guard-wrap') ? field.parentElement : null;
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.className = 'input-guard-wrap';
      field.parentNode.insertBefore(wrap, field);
      wrap.appendChild(field);
    }
    let note = wrap.querySelector('.input-guard-note');
    if (!note) {
      note = document.createElement('span');
      note.className = 'input-guard-note';
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
      note.hidden = true;
      wrap.appendChild(note);
    }
    return note;
  }
  function notify(field) {
    const note = prepare(field);
    note.textContent = kind(field) === 'number'
      ? 'Only numbers are allowed.'
      : 'Only letters, numbers, and spaces are allowed.';
    note.hidden = false;
  }
  function clear(field) {
    const wrap = field.parentElement?.classList.contains('input-guard-wrap') ? field.parentElement : null;
    const note = wrap?.querySelector('.input-guard-note');
    if (note) note.hidden = true;
  }
  function matches(field) {
    return editable(field) && (field.matches(textSelector) || field.type === 'number') && !excluded(field);
  }

  document.addEventListener('beforeinput', event => {
    const field = event.target;
    if (!matches(field) || event.inputType?.startsWith('delete')) return;
    if (event.data === null) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const candidate = field.value.slice(0, start) + event.data + field.value.slice(end);
    if (!allowed(field, candidate)) {
      event.preventDefault();
      notify(field);
    } else clear(field);
  });

  document.addEventListener('keydown', event => {
    const field = event.target;
    if (!matches(field) || field.type !== 'number' || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const candidate = field.value.slice(0, start) + event.key + field.value.slice(end);
    if (!allowed(field, candidate)) {
      event.preventDefault();
      notify(field);
    }
  });

  document.addEventListener('paste', event => {
    const field = event.target;
    if (!matches(field)) return;
    const pasted = event.clipboardData?.getData('text') ?? '';
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const candidate = field.value.slice(0, start) + pasted + field.value.slice(end);
    if (!allowed(field, candidate)) {
      event.preventDefault();
      notify(field);
    } else clear(field);
  });

  document.addEventListener('input', event => {
    const field = event.target;
    if (!matches(field)) return;
    const cleaned = kind(field) === 'number' ? cleanNumber(field.value) : cleanText(field.value);
    if (cleaned !== field.value) {
      const before = field.value.slice(0, field.selectionStart ?? field.value.length);
      field.value = cleaned;
      if (field.type !== 'number') {
        const position = cleanText(before).length;
        field.setSelectionRange(position, position);
      }
      notify(field);
    } else clear(field);
  });
}
installInputRules();
const loginPanel=$('#login-panel'),dashboard=$('#dashboard'),loginForm=$('#login-form');
let accountRows=[];
const expandedAccounts=new Set();
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
async function api(url,options={}){const response=await fetch(url,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Request failed.');return data;}
function showLogin(message=''){loginPanel.classList.remove('hidden');dashboard.classList.add('hidden');$('#login-error').textContent=message;}
function formatDate(value,withTime=false){if(!value)return 'Not recorded';const date=new Date(value);return Number.isNaN(date.valueOf())?'Not recorded':withTime?date.toLocaleString([], {dateStyle:'medium',timeStyle:'short'}):date.toLocaleDateString();}
function metric(value,unit=''){return value===null||value===undefined||value===''?'Not provided':escapeHtml(String(value)+(unit?' '+unit:''));}
function renderAccounts(){
  const search=$('#account-search').value.trim().toLowerCase();const filter=$('#activity-filter').value;const now=Date.now(),thirtyDays=30*24*60*60*1000;
  const users=accountRows.filter(user=>{const matchesSearch=!search||user.name.toLowerCase().includes(search)||user.email.toLowerCase().includes(search);const last=user.last_active_at?Date.parse(user.last_active_at):NaN;const never=!Number.isFinite(last);const matchesFilter=filter==='all'||(filter==='never'&&never)||(filter==='active'&&!never&&now-last<thirtyDays)||(filter==='inactive'&&!never&&now-last>=thirtyDays);return matchesSearch&&matchesFilter;});
  $('#users-body').innerHTML=users.length?users.map(user=>{
    const expanded=expandedAccounts.has(user.id);const action=user.role==='admin'?'<span class="protected">Protected</span>':'<button class="danger delete-user" data-user-id="'+Number(user.id)+'" data-user-name="'+escapeHtml(user.name)+'">Delete</button>';
    const arrow='<button type="button" class="expand-user" data-expand-user="'+Number(user.id)+'" aria-expanded="'+expanded+'" aria-label="'+(expanded?'Hide':'Show')+' account details for '+escapeHtml(user.name)+'"><span aria-hidden="true">&#9662;</span></button>';
    const row='<tr class="account-row"><td><span class="account-name"><strong>'+escapeHtml(user.name)+'</strong>'+arrow+'</span></td><td>'+escapeHtml(user.email)+'</td><td><span class="role '+(user.role==='admin'?'admin':'')+'">'+escapeHtml(user.role)+'</span></td><td>'+escapeHtml(formatDate(user.created_at+'Z'))+'</td><td>'+escapeHtml(formatDate(user.last_active_at,true))+'</td><td>'+action+'</td></tr>';
    if(!expanded)return row;
    const details='<tr class="account-details-row"><td colspan="6"><div class="account-detail-grid"><div><span>Gender</span><strong>'+metric(user.gender)+'</strong></div><div><span>Height</span><strong>'+metric(user.height_cm,'cm')+'</strong></div><div><span>Weight</span><strong>'+metric(user.weight_kg,'kg')+'</strong></div><div><span>BMI</span><strong>'+metric(user.bmi)+'</strong></div><div><span>Calorie goal</span><strong>'+metric(user.calories_goal,'kcal/day')+'</strong></div><div><span>Activity logs</span><strong>'+Number(user.activity_count||0)+'</strong></div><div><span>Workout sessions</span><strong>'+Number(user.workout_count||0)+'</strong></div></div></td></tr>';
    return row+details;
  }).join(''):'<tr><td colspan="6">No accounts match these filters.</td></tr>';
}
function renderActions(actions){$('#actions-list').innerHTML=actions.length?actions.map(item=>'<div class="action-item"><div><strong>Deleted account #'+Number(item.target_user_id)+'</strong><span>By '+escapeHtml(item.admin_email)+'</span></div><time>'+escapeHtml(formatDate(item.created_at+'Z',true))+'</time></div>').join(''):'<p class="muted">No account actions recorded yet.</p>';}
async function loadDashboard(){const [summary,result,history]=await Promise.all([api('/api/admin/summary'),api('/api/admin/users'),api('/api/admin/actions')]);$('#user-count').textContent=summary.users;$('#activity-count').textContent=summary.activity_logs;$('#workout-count').textContent=summary.workouts;accountRows=result.users;renderAccounts();renderActions(history.actions);}
async function enterAdmin(user){if(!user||user.role!=='admin'){showLogin('This account does not have admin access.');return;}loginPanel.classList.add('hidden');dashboard.classList.remove('hidden');$('#admin-greeting').textContent='Signed in as '+user.name+' - '+user.email;try{await loadDashboard();}catch(error){$('#dashboard-error').textContent=error.message;}}
loginForm.addEventListener('submit',async event=>{event.preventDefault();$('#login-error').textContent='';const body=Object.fromEntries(new FormData(loginForm));try{await api('/api/login',{method:'POST',body:JSON.stringify(body)});const me=await api('/api/me');if(!me.user||me.user.role!=='admin'){await api('/api/logout',{method:'POST'});showLogin('This account does not have admin access.');return;}await enterAdmin(me.user);}catch(error){showLogin(error.message);}});
$('#account-search').addEventListener('input',renderAccounts);$('#activity-filter').addEventListener('change',renderAccounts);
$('#users-body').addEventListener('click',async event=>{const expand=event.target.closest('button[data-expand-user]');if(expand){const id=Number(expand.dataset.expandUser);expandedAccounts.has(id)?expandedAccounts.delete(id):expandedAccounts.add(id);renderAccounts();return;}const button=event.target.closest('button.delete-user');if(!button)return;const choice=await window.fitpathConfirm({title:'Delete account?',message:'Permanently delete '+button.dataset.userName+' and all fitness logs for this account? This cannot be undone.',confirmText:'Delete account',danger:true});if(!choice.confirmed)return;button.disabled=true;try{$('#dashboard-error').textContent='';await api('/api/admin/users/'+encodeURIComponent(button.dataset.userId),{method:'DELETE'});expandedAccounts.delete(Number(button.dataset.userId));await loadDashboard();}catch(error){$('#dashboard-error').textContent=error.message;button.disabled=false;}});
$('#refresh').addEventListener('click',async()=>{try{$('#dashboard-error').textContent='';await loadDashboard();}catch(error){$('#dashboard-error').textContent=error.message;}});
$('#signout').addEventListener('click',async()=>{const choice=await window.fitpathConfirm({title:'Sign out?',message:'Are you sure you want to log out of the admin dashboard?',confirmText:'Sign out'});if(!choice.confirmed)return;try{await api('/api/logout',{method:'POST'});}finally{loginForm.reset();showLogin('You have signed out.');}});
(async()=>{try{const me=await api('/api/me');if(me.user)await enterAdmin(me.user);else showLogin();}catch{showLogin();}})();
