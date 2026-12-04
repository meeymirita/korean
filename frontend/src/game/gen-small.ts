// Небольшие режимы «Хлебушка» для пройденных тем: «Связки» (link), «Где находится?» (pos), «Который час?» (clock), «Малые правила» (small).
// Вынесены из `generators.ts` (его размер ограничен тестом): данные заданий и функции-генераторы, `pickW` приходит из фабрики (учёт ошибок и повторов).
import type { Question } from './types'
import { rnd, shuffle } from './util'

/** Выбор задания с весами и учётом повторов: тот же `pickW`, что в `generators.ts`. */
type PickW=<T>(arr: T[],keyFn: (x: T)=>string)=>T;

export function createSmallGens(pickW: PickW){
/* «Связки»: «или» (이나 / 나, 거나) или «и» (하고, 고) между существительными и между действиями */
/** [начало, конец, «или», «и» (пусто: только «или»)]; пропуск между словами */
const LINK_N: [string,string,string,string][]=[
  ['커피',' 차를 마셔요.','Пью кофе или чай.','Пью кофе и чай.'],
  ['책',' 신문을 읽어요.','Читаю книгу или газету.','Читаю книгу и газету.'],
  ['아침에 빵',' 과일을 먹어요.','Утром ем хлеб или фрукты.','Утром ем хлеб и фрукты.'],
  ['영화',' 드라마를 봐요.','Смотрю фильм или сериал.','Смотрю фильм и сериал.'],
  ['월요일',' 금요일에 한국어를 공부해요.','Учу корейский в понедельник или в пятницу.','Учу корейский в понедельник и в пятницу.'],
  ['도서관',' 카페에서 숙제를 해요.','Делаю домашнее задание в библиотеке или в кафе.',''],
  ['오늘',' 내일 친구를 만나요.','Встречаюсь с другом сегодня или завтра.',''],
  ['저는 사과',' 바나나를 좋아해요.','Мне нравятся яблоки или бананы.','Мне нравятся яблоки и бананы.'],
];
/** [начало (основа), конец, «или», «и» (пусто: только «или»)]; пропуск сразу после основы */
const LINK_V: [string,string,string,string][]=[
  ['영화를 보',' 책을 읽어요.','Смотрю кино или читаю книгу.','Смотрю кино и читаю книгу.'],
  ['집에서 쉬',' 공부해요.','Отдыхаю дома или учусь.','Отдыхаю дома и учусь.'],
  ['토요일에 친구를 만나',' 집에서 쉬어요.','В субботу встречаюсь с другом или отдыхаю дома.','В субботу встречаюсь с другом и отдыхаю дома.'],
  ['저녁에 전화하',' 사진을 봐요.','Вечером звоню или смотрю фотографии.','Вечером звоню и смотрю фотографии.'],
  ['아침에 커피를 마시',' 빵을 먹어요.','Утром пью кофе или ем хлеб.','Утром пью кофе и ем хлеб.'],
  ['이 옷은 크',' 작아요.','Эта одежда или слишком большая, или слишком маленькая.',''],
];
const hasJong=(s: string)=>{const c=s.charCodeAt(s.length-1)-0xAC00;return c>=0&&c<11172&&c%28!==0;};
function genLink(): Question{
  const noun=Math.random()<.55;
  const list=noun?LINK_N:LINK_V;
  const x=list[pickW(list.map((y,k)=>k),k=>'lk:'+(noun?'n':'v')+k)]!;
  const and=!!x[3]&&Math.random()<.4;
  const orRight=noun?(hasJong(x[0])?'이나':'나'):'거나';
  const orWrong=noun?(hasJong(x[0])?'나':'이나'):'';
  const right=and?(noun?'하고':'고'):orRight;
  const set=noun
    ?(and?['하고',orRight,orWrong,'거나']:[orRight,orWrong,'하고','거나'])
    :(and?['고','거나','이나','나']:['거나','고','이나','나']);
  const opts=shuffle(set).map(t=>({text:t,ko:true}));
  const why=noun
    ?(and?'«И» между существительными: 하고 (빵하고 밥). А «или» было бы 이나 / 나.':'«Или» между существительными: (이)나. После 받침 이나 (책이나), без него 나 (커피나).')
    :(and?'Основа + 고: «и» (делаю то и другое). А «или» было бы 거나.':'«Или» между действиями: основа + 거나 (보거나). К глаголу (이)나 не ставят.');
  return {type:'choice',mode:'link',key:'lk:'+(noun?'n':'v')+x[0]+(and?':a':':o'),word:null,label:'Выбери связку: «или» или «и»',sentence:{pre:x[0],post:x[1]},ru:and?x[3]:x[2],
    options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
    explain:[x[0]+right+x[1],why],hp:x[0]+'___'+x[1],hr:right,icon:'🔀'};
}

/* «Где находится?»: слова положения 앞 / 뒤 / 옆 / 위 / 아래 / 안 / 밖 и 에 / 에서 */
/** [начало, конец после слова положения, перевод, верное слово] */
const POS_P: [string,string,string,string][]=[
  ['책상','에 책이 있어요.','На столе книга.','위'],
  ['학교','에 공원이 있어요.','За школой есть парк.','뒤'],
  ['병원','에 약국이 있어요.','Рядом с больницей аптека.','옆'],
  ['의자','에 가방이 있어요.','Под стулом сумка.','아래'],
  ['가방','에 책이 있어요.','В сумке книга.','안'],
  ['교실','에 있어요.','Снаружи класса.','밖'],
  ['은행은 백화점','에 있어요.','Банк перед универмагом.','앞'],
  ['냉장고','에 우유가 있어요.','В холодильнике молоко.','안'],
  ['학교','에 은행이 있어요.','Перед школой банк.','앞'],
];
const POS_W=['앞','뒤','옆','위','아래','안','밖'];
/** [начало, конец, перевод, верная частица (에 — где находится, 에서 — где делают)] */
const POS_AT: [string,string,string,string][]=[
  ['은행 앞',' 있어요.','Перед банком (находится).','에'],
  ['은행 앞',' 기다려요.','Жду перед банком.','에서'],
  ['학교 옆',' 공원이 있어요.','Рядом со школой парк.','에'],
  ['학교 옆',' 운동해요.','Занимаюсь спортом рядом со школой.','에서'],
  ['집 앞',' 친구가 있어요.','Перед домом друг.','에'],
  ['집 앞',' 친구를 만나요.','Встречаюсь с другом перед домом.','에서'],
];
/** Русские названия мест для разбора ответа */
const POS_PLACES: Record<string,string>={'은행':'банк','병원':'больница','약국':'аптека','학교':'школа','우체국':'почта','백화점':'универмаг','공원':'парк','식당':'столовая'};
const POS_REL=['앞','뒤','옆','위','아래'];
const POS_REL_RU: Record<string,string>={'앞':'перед','뒤':'за','옆':'рядом','위':'над','아래':'под'};
const POS_INV: Record<string,string>={'앞':'뒤','뒤':'앞','옆':'옆','위':'아래','아래':'위'};
const topicOf=(w: string)=>w+(hasJong(w)?'은':'는');
/** Сложные задания: прочитать описание и ответить, не видя перевода (обратное положение или «кто где» по двум фразам) */
function genPosHard(): Question{
  const places=shuffle(Object.keys(POS_PLACES));
  const A=places[0]!,B=places[1]!,C=places[2]!;
  if(Math.random()<.5){
    const rel=rnd(['앞','뒤','위','아래','앞','뒤','위','아래','옆']);
    const inv=POS_INV[rel]!;
    const right=B+' '+inv+'에';
    const others=shuffle(POS_REL.filter(r=>r!==inv));
    const set=shuffle([right,B+' '+others[0]+'에',B+' '+others[1]+'에',B+' '+others[2]+'에']);
    const opts=set.map(t=>({text:t,ko:true}));
    const text=topicOf(B)+' '+A+' '+rel+'에 있어요. '+topicOf(A)+' 어디에 있어요?';
    return {type:'choice',mode:'pos',key:'ph:i:'+A+B+rel,word:null,label:'Прочитай и ответь: где находится?',prompt:text,promptKo:true,
      options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
      explain:[text+' → '+B+' '+inv+'에 있어요.',POS_PLACES[B]+' — '+POS_REL_RU[rel]+' ('+rel+') — '+POS_PLACES[A]+'. Значит, «'+POS_PLACES[A]+'» — с другой стороны: '+B+' '+inv+' ('+POS_REL_RU[inv]+').'],hp:text,hr:right,icon:'📍'};
  }
  const r1=rnd(POS_REL);
  const r2=rnd(POS_REL.filter(r=>r!==r1));
  const right=B+' '+r2+'에';
  const set=shuffle([right,A+' '+r2+'에',B+' '+r1+'에',A+' '+r1+'에']);
  const opts=set.map(t=>({text:t,ko:true}));
  const text=topicOf(B)+' '+A+' '+r1+'에 있어요. '+topicOf(C)+' '+B+' '+r2+'에 있어요. '+topicOf(C)+' 어디에 있어요?';
  return {type:'choice',mode:'pos',key:'ph:s:'+A+B+C+r1+r2,word:null,label:'Прочитай и ответь: где находится?',prompt:text,promptKo:true,
    options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
    explain:[text+' → '+B+' '+r2+'에 있어요.',POS_PLACES[B]+' — '+POS_REL_RU[r1]+' ('+r1+') — '+POS_PLACES[A]+'. '+POS_PLACES[C]+' — '+POS_REL_RU[r2]+' ('+r2+') — '+POS_PLACES[B]+'. Вопрос про «'+POS_PLACES[C]+'»: берём вторую фразу.'],hp:text,hr:right,icon:'📍'};
}
function genPos(): Question{
  if(Math.random()<.7)return genPosHard();
  const at=Math.random()<.3;
  if(at){
    const i=pickW(POS_AT.map((y,k)=>k),k=>'pa:'+k);
    const x=POS_AT[i]!;
    const opts=shuffle(['에','에서','를','은']).map(t=>({text:t,ko:true}));
    return {type:'choice',mode:'pos',key:'pa:'+i,word:null,label:'Где находится или где делают?',sentence:{pre:x[0],post:x[1]},ru:x[2],
      options:opts,correct:opts.findIndex(o=>o.text===x[3]),right:x[3],
      explain:[x[0]+x[3]+x[1],x[3]==='에'?'Где что-то находится (있어요): 에.':'Где что-то делают (기다려요, 운동해요, 만나요): 에서.'],hp:x[0]+'___'+x[1],hr:x[3],icon:'📍'};
  }
  const i=pickW(POS_P.map((y,k)=>k),k=>'pp:'+k);
  const x=POS_P[i]!;
  const set=shuffle([x[3]].concat(shuffle(POS_W.filter(w=>w!==x[3])).slice(0,3)));
  const opts=set.map(t=>({text:t,ko:true}));
  return {type:'choice',mode:'pos',key:'pp:'+i,word:null,label:'Где находится? Выбери слово положения',sentence:{pre:x[0],post:x[1]},ru:x[2],
    options:opts,correct:opts.findIndex(o=>o.text===x[3]),right:x[3],
    explain:[x[0]+' '+x[3]+x[1],'Слово положения стоит после существительного, а за ним 에: «'+x[3]+'» — '+({'앞':'перед','뒤':'за, сзади','옆':'рядом','위':'над, на','아래':'под','안':'внутри','밖':'снаружи'} as Record<string,string>)[x[3]]+'.'],hp:x[0]+' ___'+x[1],hr:x[3],icon:'📍'};
}

/* «Который час?»: 시 (исконные числа) и 분 (китайские), 부터 / 까지 / 에 */
const CLOCK_H=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉','열','열한','열두'];
const CLOCK_HL=['','하나','둘','셋','넷'];
const SINO_D=['','일','이','삼','사','오','육','칠','팔','구'];
const sinoUnder60=(n: number)=>{const t=Math.floor(n/10),u=n%10;return (t>1?SINO_D[t]!:'')+(t>0?'십':'')+SINO_D[u]!;};
const CLOCK_NAT_MIN: Record<number,string>={5:'다섯',10:'열',15:'열다섯',20:'스무',40:'마흔',45:'마흔다섯',50:'쉰'};
const CLOCK_MINS=[5,10,15,20,40,45,50];
/** [начало, конец, перевод, верная частица] */
const CLOCK_P: [string,string,string,string][]=[
  ['월요일',' 금요일까지 일해요.','Работаю с понедельника по пятницу.','부터'],
  ['아홉 시부터 여섯 시',' 일해요.','Работаю с девяти до шести.','까지'],
  ['내일',' 학교에 갈 거예요.','С завтрашнего дня пойду в школу.','부터'],
  ['몇 시',' 일해요?','До скольки вы работаете?','까지'],
  ['일곱 시',' 일어나요.','Встаю в семь.','에'],
  ['몇 시',' 일어나요?','В котором часу ты встаёшь?','에'],
  ['열한 시부터 열두 시',' 쉬어요.','Отдыхаю с одиннадцати до двенадцати.','까지'],
];
const timeKo=(h: number,m: number)=>m===0?CLOCK_H[h]!+' 시':CLOCK_H[h]!+' 시 '+sinoUnder60(m)+' 분';
const pad2=(n: number)=>(n<10?'0':'')+n;
const CLOCK_START=[5,10,15,20,25,35,40,45,50];
const CLOCK_ADD=[10,15,20,25,35,40,45,50];
const CLOCK_DUR=[5,10,15,20,25,35,40,45,50,55];
/** Сложные задания: сложить время, сосчитать минуты между двумя временами, найти самое раннее; всё записано по-корейски */
function genClockHard(kind: 'add'|'dur'|'early'): Question{
  if(kind==='add'){
    for(let t=0;t<40;t++){
      const h0=1+Math.floor(Math.random()*11),m0=rnd(CLOCK_START),add=rnd(CLOCK_ADD);
      const tot=m0+add,h=h0+Math.floor(tot/60),m=tot%60;
      if(m===0||m===30)continue;
      const right=timeKo(h,m);
      const wrong=[timeKo(h0,m),timeKo(h%12+1,m),timeKo(h,(m+10)%60===0||(m+10)%60===30?(m+20)%60:(m+10)%60),timeKo(h0+1,(m+5)%60===0||(m+5)%60===30?(m+15)%60:(m+5)%60)].filter((v,k,a)=>v!==right&&a.indexOf(v)===k).slice(0,3);
      if(wrong.length<3)continue;
      const opts=shuffle([right].concat(wrong)).map(x=>({text:x,ko:true}));
      const text='Сейчас '+h0+':'+pad2(m0)+'. Какое время будет через '+add+' минут?';
      return {type:'choice',mode:'clock',key:'ca:'+h0+':'+m0+':'+add,word:null,label:'Сложи время и скажи по-корейски',prompt:text,promptKo:false,
        options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
        explain:[h0+':'+pad2(m0)+' + '+add+' мин = '+h+':'+pad2(m)+' → '+right,'Минуты складываются, при 60 минутах час прибавляется. Читаем: часы исконным числом ('+CLOCK_H[h]!+' 시), минуты китайским ('+sinoUnder60(m)+' 분).'],hp:text,hr:right,icon:'🕒'};
    }
  }
  if(kind==='dur'){
    const h1=1+Math.floor(Math.random()*10),m1=rnd([0,10,20,40,50]),d=rnd(CLOCK_DUR);
    const tot=m1+d,h2=h1+Math.floor(tot/60),m2=tot%60;
    const right=sinoUnder60(d)+' 분';
    const near=shuffle([d-10,d-5,d+5,d+10,d+15].filter(v=>v>0&&v<=60&&v!==d)).slice(0,3);
    const opts=shuffle([right].concat(near.map(v=>sinoUnder60(v)+' 분'))).map(x=>({text:x,ko:true}));
    const text='Фильм идёт с '+timeKo(h1,m1)+' до '+timeKo(h2,m2)+'. Сколько минут?';
    return {type:'choice',mode:'clock',key:'cd:'+h1+':'+m1+':'+d,word:null,label:'Сколько это минут?',prompt:text,promptKo:false,
      options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
      explain:[h1+':'+pad2(m1)+' → '+h2+':'+pad2(m2)+' = '+d+' мин → '+right,'Прочитай оба времени и вычти: минуты называются китайским числом + 분.'],hp:text,hr:right,icon:'🕒'};
  }
  const hs=shuffle([2,3,4,5,6,7,8,9,10,11]).slice(0,2);
  const all: {h: number;m: number}[]=[];
  for(let t=0;all.length<4&&t<60;t++){
    const x={h:rnd(hs),m:rnd([5,10,15,20,40,45,50])};
    if(!all.some(y=>y.h===x.h&&y.m===x.m))all.push(x);
  }
  const early=[...all].sort((x,y)=>x.h*60+x.m-(y.h*60+y.m))[0]!;
  const right=timeKo(early.h,early.m);
  const opts=all.map(x=>({text:timeKo(x.h,x.m),ko:true}));
  return {type:'choice',mode:'clock',key:'ce:'+all.map(x=>x.h+':'+x.m).join(','),word:null,label:'Какое время самое раннее?',prompt:'Прочитай все четыре и выбери самое раннее',promptKo:false,
    options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
    explain:[all.map(x=>x.h+':'+pad2(x.m)).join(' · ')+' → раньше всех '+early.h+':'+pad2(early.m),right+' — самое раннее: сначала сравни часы, при равных часах минуты.'],hp:'самое раннее',hr:right,icon:'🕒'};
}
function genClock(): Question{
  const r=Math.random();
  if(r<.3)return genClockHard('add');
  if(r<.55)return genClockHard('dur');
  if(r<.75)return genClockHard('early');
  if(Math.random()<.45){
    const i=pickW(CLOCK_P.map((y,k)=>k),k=>'cp:'+k);
    const x=CLOCK_P[i]!;
    const opts=shuffle(['부터','까지','에','에서']).map(t=>({text:t,ko:true}));
    return {type:'choice',mode:'clock',key:'cp:'+i,word:null,label:'С, до или в? Выбери частицу',sentence:{pre:x[0],post:x[1]},ru:x[2],
      options:opts,correct:opts.findIndex(o=>o.text===x[3]),right:x[3],
      explain:[x[0]+x[3]+x[1],x[3]==='부터'?'부터 — начало («с»).':x[3]==='까지'?'까지 — конец («до»).':'에 — в какое время («в семь»).'],hp:x[0]+'___'+x[1],hr:x[3],icon:'🕒'};
  }
  const h=1+Math.floor(Math.random()*12);
  const m=rnd(CLOCK_MINS);
  const say=(hh: string,mm: string)=>hh+' 시 '+mm+' 분';
  const right=say(CLOCK_H[h]!,sinoUnder60(m));
  const wrongHour=say(sinoUnder60(h),sinoUnder60(m));
  const wrongMin=say(CLOCK_H[h]!,CLOCK_NAT_MIN[m]!);
  const other=rnd(CLOCK_MINS.filter(v=>v!==m));
  const wrongOther=say(CLOCK_H[h]!,sinoUnder60(other));
  const long=h<=4?say(CLOCK_HL[h]!,sinoUnder60(m)):say(CLOCK_H[h%12+1]!,sinoUnder60(m));
  const wrong=[wrongHour,wrongMin,h<=4?long:wrongOther,wrongOther,say(CLOCK_H[h%12+1]!,sinoUnder60(m))].filter((v,k,arr)=>v!==right&&arr.indexOf(v)===k).slice(0,3);
  const opts=shuffle([right].concat(wrong)).map(t=>({text:t,ko:true}));
  const clock=h+':'+(m<10?'0'+m:m);
  return {type:'choice',mode:'clock',key:'ck:'+clock,word:null,label:'Прочитай время по-корейски',prompt:clock,promptKo:false,
    options:opts,correct:opts.findIndex(o=>o.text===right),right:right,
    explain:[clock+' — '+right,'Часы исконными числами с коротким счётом: '+CLOCK_H[h]!+' 시 (1–4: 한, 두, 세, 네), минуты китайскими: '+sinoUnder60(m)+' 분.'],hp:clock,hr:right,icon:'🕒'};
}

/* «Малые правила»: 안, 들, 주세요, 저는 / 제가, 의 */
/** [начало, конец, перевод, верный ответ, неверные, подсказка к разбору, подпись] */
const SMALL: [string,string,string,string,string[],string,string][]=[
  ['저는 커피를',' 마셔요.','Я не пью кофе.','안',['도','만','에'],'안 стоит перед глаголом: «не».','Отрицание: 안'],
  ['주말에 공부',' 해요.','В выходные не учусь.','안',['도','만','를'],'У слов на 하다 안 встаёт перед 하다: 공부 안 해요.','Отрицание: 안'],
  ['친구들',' 학교에 가요.','А друзья идут в школу.','은',['는','을','를'],'После 들 есть 받침 (ㄹ): 은, 이, 을, а не 는, 가, 를. 은 — тема («а что до друзей»).','Частица после 들'],
  ['학생들',' 도서관에서 숙제해요.','Именно ученики делают задание в библиотеке.','이',['가','을','를'],'После 들 есть 받침 (ㄹ): 이, а не 가. 이 — «именно они».','Частица после 들'],
  ['물','.','Дайте воды, пожалуйста.','주세요',['먹어요','가요','있어요'],'Просьба «дайте»: что просишь + 주세요.','Просьба'],
  ['커피 두 잔','.','Два кофе, пожалуйста.','주세요',['먹어요','가요','있어요'],'Просьба «дайте»: что просишь + 주세요.','Просьба'],
  ['',' 학생이에요.','Я студент (о себе).','저는',['제가','저가','제는'],'О себе: 저는. 제가 — «именно я».','Я: 저는 или 제가'],
  ['',' 학생이에요.','Это я студент (именно я).','제가',['저는','저가','제는'],'Перед 가 «я» меняется: 저 → 제가 (не 저가).','Я: 저는 или 제가'],
  ['이거는 마리 씨',' 볼펜이에요.','Это ручка Мари.','의',['에','를','하고'],'의 ставится между владельцем и предметом.','Принадлежность: 의'],
  ['',' 이름은 유진이에요.','Меня зовут Юджин.','제',['저','저가','저를'],'저 + 의 = 제: «мой».','Принадлежность: 의'],
];
function genSmall(): Question{
  const i=pickW(SMALL.map((y,k)=>k),k=>'sm:'+k);
  const x=SMALL[i]!;
  const opts=shuffle([x[3]].concat(x[4])).map(t=>({text:t,ko:true}));
  const glue=['은','이','의'].includes(x[3])?'':' ';
  const whole=(x[0]?x[0]+glue:'')+x[3]+x[1];
  return {type:'choice',mode:'small',key:'sm:'+i,word:null,label:x[6],sentence:{pre:x[0],post:x[1]},ru:x[2],
    options:opts,correct:opts.findIndex(o=>o.text===x[3]),right:x[3],
    explain:[whole,x[5]],hp:x[0]+' ___'+x[1],hr:x[3],icon:'🧩'};
}


return {genLink,genPos,genClock,genSmall};
}
