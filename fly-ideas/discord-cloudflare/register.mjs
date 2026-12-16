const {DISCORD_TOKEN:token,DISCORD_APPLICATION_ID:app,DISCORD_GUILD_ID:guild}=process.env;
if(!token || !/^\d+$/.test(app||'') || (guild && !/^\d+$/.test(guild))) { console.error('Заполните .env: DISCORD_TOKEN, DISCORD_APPLICATION_ID и, при необходимости, DISCORD_GUILD_ID.'); process.exit(1); }
const commands=[
 {name:'fly-look',description:'Попросить муху посмотреть фото (передаётся в Cloudflare AI)',type:1,options:[{type:11,name:'photo',description:'Ваше фото JPEG, PNG или WebP до 2 МБ',required:true}]},
 {name:'fly-usage',description:'Дневной счётчик AI и последнее решение модели',type:1},
];
const base=`https://discord.com/api/v10/applications/${app}${guild?`/guilds/${guild}`:''}/commands`;
for(const command of commands) {
 const res=await fetch(base,{method:'POST',headers:{Authorization:`Bot ${token}`,'Content-Type':'application/json'},body:JSON.stringify(command)});
 if(!res.ok) { console.error(`Не удалось зарегистрировать ${command.name}: HTTP ${res.status}`); process.exit(1); }
 console.log(`Зарегистрирована /${command.name}`);
}
console.log(guild?'Команды добавлены на выбранный сервер.':'Глобальная регистрация может занять время.');
