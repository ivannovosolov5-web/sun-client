const get=id=>document.getElementById(id);
const state=new URLSearchParams(location.hash.slice(1)).get('desktop');
let register=false;
let account=null;
const ask=(action,body)=>fetch('/api/auth?action='+encodeURIComponent(action),body===undefined?{}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
}).then(async response=>{
  const json=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(json.error||'Не удалось связаться с сервером.');
  return json;
});
const say=text=>{get('message').textContent=text;};
function render(){
  get('account').hidden=!!account;
  get('approved').hidden=!account;
  get('hint').textContent=account?'Аккаунт: '+account.username+'. Подтверди вход только если сам открыл лоадер.':'Войди в аккаунт Sun Client, чтобы получить код.';
  get('user-row').hidden=!register;
  get('user').required=register;
  get('identity').type=register?'email':'text';
  get('identity-label').textContent=register?'Почта':'Имя пользователя или почта';
  get('password').autocomplete=register?'new-password':'current-password';
  get('password').minLength=register?10:1;
  get('submit').textContent=register?'Зарегистрироваться':'Войти';
  get('toggle').textContent=register?'У меня есть аккаунт':'Создать аккаунт';
}
async function withButton(button,task){
  button.disabled=true;
  say('');
  try{await task();}catch(error){say(error.message);}finally{button.disabled=false;}
}
if(!state||!/^[\w-]{43}$/.test(state)){
  get('hint').textContent='Открой эту страницу через кнопку «Войти через сайт» в лаунчере Sun Client.';
}else{
  get('toggle').onclick=()=>{register=!register;render();say('');};
  get('account').onsubmit=event=>{
    event.preventDefault();
    withButton(get('submit'),async()=>{
      const password=get('password').value,identity=get('identity').value;
      const result=await ask(register?'/register':'/login',register?{email:identity,username:get('user').value,password}:{login:identity,password});
      account=result.user;
      get('password').value='';
      render();
    });
  };
  get('issue').onclick=()=>withButton(get('issue'),async()=>{
    const result=await ask('/launcher/ticket',{state});
    get('code').value=result.code;
    get('code-section').hidden=false;
    say('Код действует пять минут. Скопируй его и вернись в лоадер.');
  });
  get('copy').onclick=()=>withButton(get('copy'),async()=>{
    try{await navigator.clipboard.writeText(get('code').value);say('Код скопирован. Нажми «Вставить код» в лоадере.');}
    catch{get('code').select();say('Нажми Ctrl+C, чтобы скопировать выделенный код.');}
  });
  get('logout').onclick=()=>withButton(get('logout'),async()=>{
    await ask('/logout',{});
    account=null;
    get('code').value='';
    get('code-section').hidden=true;
    render();
  });
  ask('/me').then(data=>{account=data.user;render();}).catch(error=>{render();say(error.message);});
}
