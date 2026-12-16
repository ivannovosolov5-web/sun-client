const schema = [
  'CREATE TABLE IF NOT EXISTS sun_private.sun_profiles (user_id uuid PRIMARY KEY REFERENCES sun_private.sun_users(id) ON DELETE CASCADE, nickname text NOT NULL, avatar text NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sun_private.sun_friends (a uuid NOT NULL REFERENCES sun_private.sun_users(id) ON DELETE CASCADE, b uuid NOT NULL REFERENCES sun_private.sun_users(id) ON DELETE CASCADE, sender uuid NOT NULL, accepted integer NOT NULL DEFAULT 0, updated bigint NOT NULL, CHECK(a<b AND sender IN(a,b)), PRIMARY KEY(a,b))',
  'CREATE INDEX IF NOT EXISTS sun_friends_b ON sun_private.sun_friends(b)'
];

async function identity(db,user) {
  const p=(await db.query('SELECT nickname,avatar FROM sun_private.sun_profiles WHERE user_id=$1',[user.id])).rows[0];
  return {displayName:p?.nickname||user.username, avatar:p?.avatar||''};
}

async function community(db,user,path,body) {
  const id=user.id;
  const error=(status,error)=>[status,{error}];
  if(path==='/profile/save'){
    const name=typeof body.displayName==='string'?body.displayName.trim().normalize('NFC'):'';
    if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,23}$/u.test(name))
      return error(400,'Имя должно начинаться с буквы или цифры. До 24 символов, можно пробел, точку, дефис и _.');
    const img=body.avatar;
    if(typeof img!=='string'||img.length>48000||(img&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(img)))
      return error(400,'Не удалось сохранить фото. Выберите другое изображение.');
    await db.query('INSERT INTO sun_private.sun_profiles(user_id,nickname,avatar) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname,avatar=excluded.avatar',[id,name,img]);
    return [200,{displayName:name,avatar:img}];
  }
  if(path==='/party'){
    const {rows}=await db.query(`SELECT u.username,p.nickname,p.avatar,f.accepted,f.sender
      FROM sun_private.sun_friends f JOIN sun_private.sun_users u ON u.id=CASE WHEN f.a=$1 THEN f.b ELSE f.a END
      LEFT JOIN sun_private.sun_profiles p ON p.user_id=u.id
      WHERE f.a=$1 OR f.b=$1 ORDER BY f.updated DESC`,[id]);
    const result={friends:[],incoming:[],outgoing:[]};
    for(const row of rows){
      const group=row.accepted?'friends':row.sender===id?'outgoing':'incoming';
      result[group].push({username:row.username,displayName:row.nickname||row.username,avatar:row.avatar||''});
    }
    return [200,result];
  }
  const name=typeof body.username==='string'?body.username.trim().replace(/^@/,''):'';
  if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(name))return error(400,'Введите основной юзернейм.');
  const target=(await db.query('SELECT id FROM sun_private.sun_users WHERE username_key=$1',[name.toLowerCase()])).rows[0];
  if(!target)return error(404,'Пользователь не найден.');
  if(target.id===id)return error(400,'Нельзя добавить себя.');
  const pair=[id,target.id].sort();
  const table='sun_private.sun_friends';
  if(body.action==='invite'){
    const r=await db.query('INSERT INTO '+table+'(a,b,sender,updated) VALUES($1,$2,$3,$4) ON CONFLICT(a,b) DO NOTHING RETURNING a',[...pair,id,Date.now()]);
    return r.rows.length?[200,{ok:true}]:error(409,'Вы уже друзья или заявка уже есть. Проверьте входящие и исходящие.');
  }
  const filter=' WHERE a=$1 AND b=$2 AND accepted=0 AND sender=$3 RETURNING a';
  let r;
  if(body.action==='accept')r=await db.query('UPDATE '+table+' SET accepted=1,updated=$4'+filter,[...pair,target.id,Date.now()]);
  else if(body.action==='decline'||body.action==='cancel')r=await db.query('DELETE FROM '+table+filter,[...pair,body.action==='cancel'?id:target.id]);
  else if(body.action==='remove')r=await db.query('DELETE FROM '+table+' WHERE a=$1 AND b=$2 AND accepted=1 RETURNING a',pair);
  else return error(400,'Неизвестное действие.');
  return r.rows.length?[200,{ok:true}]:error(409,'Заявка уже недоступна.');
}
module.exports={schema,identity,community};
