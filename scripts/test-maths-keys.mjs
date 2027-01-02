import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mathKeys} from '../dist/maths-keys.js';

const source=JSON.parse(readFileSync(new URL('../dist/data/past-bank.json',import.meta.url))).questions;
const checked=new Set();
let total=0;
for(const [id,parts] of Object.entries(mathKeys)){
  const q=source.find(q=>q.id===id);
  assert.ok(q?.officialMarkScheme && q.markSchemePages.length,id);
  // The standalone numbers in parentheses are the part totals, in printed order.
  const marks=Array.from(q.searchText.matchAll(/^\s*\((\d+)\)\s*$/gm),m=>+m[1]);
  assert.deepEqual(parts.map(p=>p.marks),marks,id);
  assert.equal(parts.reduce((s,p)=>s+p.marks,0),q.marks,id);
  assert.equal(new Set(parts.map(p=>p.label)).size,parts.length,id);
  assert.ok(parts.every(p=>p.label==='' || /^(?:\([a-z]+\))+$/.test(p.label)),id);
  total+=parts.filter(p=>p.value!==undefined).length;
}
const {sqrt,acos,asin,sin,cos,exp,log,log10,cbrt,round,PI}=Math;
const side=(a,b,C)=>sqrt(a*a+b*b-2*a*b*cos(C));
const trap=(h,...y)=>h*(y.reduce((a,b)=>a+b,0)-(y[0]+y.at(-1))/2);
const nearestTen=n=>round(n/10)*10;
function check(id,results){
  assert.ok(!checked.has(id),id);
  checked.add(id);
  const parts=mathKeys[id];
  assert.deepEqual(parts.filter(p=>p.value!==undefined).map(p=>p.label),Object.keys(results),id);
  for(const [label,n] of Object.entries(results)){
    const {value,dp,sf}=parts.find(p=>p.label===label);
    assert.match(value,/^-?\d+(?:\.\d+|\/[1-9]\d*)?$/,id);
    assert.ok(!(dp && sf));
    if(dp!==undefined)assert.equal(value,n.toFixed(dp),id+label);
    else if(sf!==undefined){
      const rounded=n.toPrecision(sf);
      assert.equal(value,rounded.includes('e')?String(Number(rounded)):rounded,id+label);
    }
    else {
      const [a,b=1]=value.split('/').map(Number);
      assert.ok(Math.abs(a/b-n)<1e-9,id+label+' expected '+n);
    }
  }
}

// P1. Each sector here shares an edge with a triangle. Exclude shared lengths.
{
  const D=PI-asin(6*sin(.7)/5),OD=5*sin(PI-D-.7)/sin(.7);
  check('P1-2019-06-Q07',{'(a)':18*(2*PI-.7),'(b)':D,'(c)':6*(2*PI-.7)+6-OD+5});
  check('P1-2019-10-Q02',{'(b)':1.85-2*(3.45-1.85)/5});
  const angle=PI+acos(4/12),h=sqrt(12**2-4**2);
  check('P1-2020-01-Q04',{'(b)':72*angle+2*h,'(c)':12*angle+16+h});
  check('P1-2020-10-Q06',{'(a)':(2-11)/(8+4)});
  check('P1-2021-01-Q02',{'(b)':sqrt((125-8)*16/(2.4**3-2**3)+9)});
  const O=PI-asin(14*sin(.43)/6),alpha=2*PI-O;
  check('P1-2021-01-Q05',{'(a)':O,'(b)':6*alpha,'(c)':18*alpha+42*sin(PI-.43-O)});
  const r=12+14/3;
  check('P1-2021-06-Q07',{'(a)':48/4,'(c)':1.8*r,'(d)':.9*r*r+4*r});
  const px=(36-10)/(2/3+1.5);
  check('P1-2021-10-Q05',{'(b)':(24+15)/2*(2*px/3+10)});
  const OB=side(.6,1.4,2),a=2*(PI-2-asin(.6*sin(2)/OB));
  check('P1-2021-10-Q07',{'(b)':2.8+.6*(2*PI-a),'(c)':.6*1.4*sin(2)+.18*(2*PI-a)});
  check('P1-2022-01-Q05',{'(b)':4.5*(PI-1.4-sin(PI-1.4)),'(c)':3*(PI-1.4)+6*cos(.7)});
  check('P1-2022-01-Q08',{'(a)':2/5});
  check('P1-2022-01-Q09',{'(a)':-3/cos(0)});
  const s=21*sin(25*PI/180)/13;
  check('P1-2022-06-Q02',{'(a)':s,'(b)':180-asin(s)*180/PI});
  check('P1-2022-10-Q03',{'(b)':3+(2.5-1.05)*2/(1.65-1.05)});
  check('P1-2022-10-Q07',{'(b)':Math.max(-4,-1,2,3)/2});
  const R=sqrt(80/2.4),A=(PI-2.4)/2;
  check('P1-2023-01-Q06',{'(a)':R,'(b)':A,'(c)':40+6.25*R*sin(A),'(d)':12.5+R*2.4+2*side(6.25,R,A)});
  check('P1-2023-01-Q08',{'(b)':2*7-4});
  // tan(x)=mx, m>1, on (-nπ,nπ) has a root at 0 and one per positive branch plus its reflection.
  const roots=n=>2*n+1;
  check('P1-2023-01-Q09',{'(b)(i)':roots(1),'(b)(ii)':roots(2),'(b)(iii)':roots(100)});
  const out=sqrt(1.2**2+90/.3);
  check('P1-2023-10-Q09',{'(c)':round((out-1.2)*2+out*.6+.72)});
}
// P1. All intermediate angles are in radians. Use full precision until the requested rounding.
{
  const s=2*100/(15*25);
  check('P1-2024-01-Q02',{'(a)':s,'(b)':side(15,25,PI-asin(s))});
  const outer=9/.8,inner=outer*5/8;
  check('P1-2024-01-Q08',{'(b)':9+2*(outer-inner)+(2*PI-.8)*inner,
    '(c)':round(.4*outer**2+(PI-.4)*inner**2)});
  const sector=.5*6**2*1.3,B=acos((10.8**2+6**2-12.2**2)/(2*10.8*6)),D=PI-B-1.3;
  check('P1-2024-06-Q05',{'(a)':sector,'(b)':B,'(c)':sector+3*10.8*sin(B)+18*sin(D)*cos(D)});
  check('P1-2024-06-Q07',{'(b)':(6*5**2+14-12*5)/(2*5-2)});
  check('P1-2024-06R-Q04',{'(b)':3-6**2/8});
  const F=(PI-2.275)/2;
  check('P1-2024-06R-Q06',{'(b)':12.8+2*side(6.2,6.4,F)+6.2*2.275,
    '(c)':6.2*6.4*sin(F)+.5*6.2**2*2.275});
  // The rectangle has edge vectors AB=(10,4), BC=(12/5,-6).
  check('P1-2024-06R-Q07',{'(c)':10*6+4*12/5});
  check('P1-2024-10-Q05',{'(a)':5*(2+1.2)});
  const b=(65**2-58**2)/(10**3-5**3);
  check('P1-2025-01-Q03',{'(b)':cbrt((85**2-58**2)/b+5**3)});
  const A=PI-asin(3.4*sin(PI/6)/1.9);
  const OA=1.9*sin(PI-PI/6-A)/sin(PI/6),area=.5*OA*3.4*sin(PI/6);
  check('P1-2025-01-Q08',{'(a)':A,'(b)':area,'(d)':round(OA+1.9+3.4+3*area/3.4)});
  const O=PI-.6-asin(17*sin(.6)/15);
  check('P1-2025-06-Q06',{'(b)':.5*225*(2*PI-O)+.5*15*17*sin(O),'(c)':15*(2*PI-O)+2+side(17,15,O)});
  const CQ=side(1.84,.5,.8),arc=2*PI-asin(.5*sin(.8)/CQ);
  check('P1-2025-06A-Q09',{'(a)':CQ,'(c)':.5*1.84*.5*sin(.8)+.5*CQ**2*arc,'(d)':1.84-CQ+.5+CQ*arc});
}

// P2. Check strict inequalities at the first qualifying discrete term.
{
  check('P2-2019-06-Q01',{'(b)':100*((2*3-1)+(2*(4-3)-1))});
  const ratio=(31500/16200)**(1/9);
  check('P2-2019-06-Q07',{'(a)':16200+15300/9,'(b)':nearestTen(16200*ratio),
    '(c)':nearestTen(5*(31500+16200)-16200*(ratio**10-1)/(ratio-1))});
  check('P2-2020-01-Q01',{'(a)':trap(3,2,3.32,4,4.46,4.81)});
  const r=cbrt(34/30);
  check('P2-2020-01-Q05',{'(a)':(r-1)*100,'(b)':Math.ceil(log(75/30)/log(r))});
  const u=n=>5*n+3*(-1)**n;
  check('P2-2020-01-Q08',{'(ii)(a)':u(5),'(ii)(b)':Array.from({length:59},(_,i)=>u(i+1)).reduce((s,n)=>s+n)});
  check('P2-2020-10-Q05',{'(a)':100+5*39,'(b)':(200+59*5)*30});
  const common=cbrt(512/25/(-320));
  check('P2-2020-10-Q08',{'(b)':common,'(c)':-320/common*(1-common**13)/(1-common)});
  let w=0,sum=0;
  while(sum<350)sum+=5+w++*.25;
  check('P2-2021-06-Q01',{'(b)':w});
  check('P2-2021-06-Q06',{'(a)':3**2+4**2-4**2});
  check('P2-2021-10-Q02',{'(b)':(-9+sqrt(9**2+4*6*105))/12});
  check('P2-2021-10-Q04',{'(a)':(1.5**2-2)*(2*1.5-3)-21});
  check('P2-2021-10-Q05',{'(a)':480-13*15,'(c)':(65-sqrt(65**2-4*1036))/2});
  check('P2-2021-10-Q07',{'(i)':Math.ceil(1+(100*log(10)-log(4))/log(6)),'(ii)(d)':30*(1-(-.2)**4)/1.2});
  check('P2-2022-01-Q01',{'(a)':trap(.5,6.792,6.298,5.858,5.466,5.113)});
  const first20=10*(100+62),ratioPost=sqrt(60/62);
  let depth=first20,nHits=20;
  while(depth<=3000)depth+=62*ratioPost**(++nHits-20);
  check('P2-2022-01-Q08',{'(b)':first20,'(c)':ratioPost,'(d)':nHits});
  const signed=(4-sqrt(16+4*3*4))/6;
  check('P2-2022-06-Q06',{'(b)':8/signed**3,'(c)':8/signed**3/(1-signed)});
  check('P2-2022-10-Q06',{'(a)':trap(.5,3,2.6833,2.4,2.1466,1.92)});
  check('P2-2022-10-Q08',{'(b)':16/(2/3-8/27)*3*(1-(2/3)**10)});
  check('P2-2023-01-Q01',{'(a)':trap(.5,2.287,4.470,6.719,7.291,2.834)});
  const x=cbrt(2592/12);
  check('P2-2023-01-Q02',{'(c)':x,'(e)':6*x*x+2592/x});
  const first=20/.8**2;
  check('P2-2023-01-Q07',{'(b)':first,'(c)':Math.ceil(log(1-156*.2/first)/log(.8))});
  check('P2-2023-06-Q01',{'':trap(.2,9.2,8.4556,3.8512,5.0342,7.8297,8.6)});
  check('P2-2023-06-Q04',{'(a)':3**5});
  check('P2-2023-06-Q06',{'(c)':Math.ceil(log(1+3000/27)/log(4/3))});
  check('P2-2023-06-Q07',{'(b)':(18+sqrt(18**2+4*5*20))/10});
  const crossSection=trap(3,0,1.52,2.74,3.12,3.08,0);
  check('P2-2023-10-Q06',{'(a)':crossSection,'(b)':crossSection*1.5*60});
  check('P2-2023-10-Q08',{'(a)':360/10-9*4/2});
}
// P2. Use the tabulated ordinates, even when an underlying function is known.
{
  check('P2-2024-01-Q01',{'':(3-3*2**2+8*2-2)/2**3});
  check('P2-2024-01-Q04',{'(b)':trap(2.5,13,6.280,4.577,4.146,4.037,4.009)});
  const ratio=(4000/300)**(1/11);
  check('P2-2024-01-Q07',{'(a)':nearestTen(300+3700*3/11),'(b)':nearestTen(300*ratio),
    '(c)':nearestTen(6*(300+4000)-300*(ratio**12-1)/(ratio-1))});
  // u_6=2, (u_5+u_6)/2=-8. Sum until the first strict inequality.
  let terms=0,sum=0;
  for(;sum<=8000;terms++)sum+=2+(terms-5)*20;
  check('P2-2024-06-Q02',{'(b)':terms});
  const x=10-sqrt(100+156);
  assert.ok(x<2 && x>-10);
  check('P2-2024-06-Q03',{'(i)':x});
  check('P2-2024-06-Q04',{'(a)':(2-2)*(2*2**2+5*2+11)+21});
  check('P2-2024-06-Q06',{'(b)':trap(.3,0,.3246,.8629,1.6643,2.7896,4.3137)});
  check('P2-2024-06-Q08',{'(i)':acos((13-sqrt(13**2+4*6*5))/12),'(ii)(b)':10+12});
  check('P2-2024-06R-Q01',{'(a)':(4+2*7)/3});
  check('P2-2024-06R-Q02',{'(a)':(19.3-trap(1.5,4.16,2.91,0,1.73,1.37,1.43,2.28))/1.5});
  const k=(11+sqrt(11**2+4*2*40))/4;
  check('P2-2024-06R-Q08',{'(i)(b)':((900-500)/8+1)*(900+500)/2,'(ii)(b)':(k+4)/(1-(k-2)/(k+4))});
  check('P2-2024-10-Q01',{'(a)':trap(1.25,3.479,6.101,7.448,6.823,5.182)});
  const jem=150*(40+299*.5),r=(250/20)**(1/299);
  check('P2-2024-10-Q07',{'(b)':jem,'(c)':nearestTen(jem-20*(r**300-1)/(r-1))});
  const n=1+(254-2)/3;
  check('P2-2025-01-Q01',{'(a)':n,'(b)':n*(2+254)/2});
  check('P2-2025-01-Q02',{'(b)':(2-2.05)/5});
  check('P2-2025-01-Q03',{'(b)':cbrt(8*120/(3*6))});
  const common=cbrt(1-70.2/75);
  check('P2-2025-01-Q04',{'(a)':common,'(b)':75*(1-common)});
  check('P2-2025-01-Q06',{'(b)':4-3*(7-5)});
  check('P2-2025-06-Q01',{'(b)':(1316-5*21*16)/(-4*7)});
  check('P2-2025-06-Q05',{'(a)':trap(1.5,12,4.243,1.5,.530,.188,.066,.023)});
  let first=1,max=0;
  while(10*.8**(first-1)>=.0005)first++;
  for(let t=850;t>0;t-=7)max+=t;
  check('P2-2025-06-Q07',{'(i)(a)':10/(1-.8),'(i)(b)':first,'(ii)':max});
  const least=cbrt(20/12);
  check('P2-2025-06-Q09',{'(b)':6*least**2+20/least});
  const q=cbrt(-8/64);
  check('P2-2025-06A-Q02',{'(b)':64/(q*q*(1-q))});
  check('P2-2025-06A-Q03',{'(a)':(3*4**2+4*4-5)*(-4+4)-5});
  check('P2-2025-06A-Q04',{'(a)':1/(3**4-1)});
  check('P2-2025-06A-Q06',{'(ii)(a)':4-3});
  const power=1/(1-2*270/24**2);
  check('P2-2025-06A-Q07',{'(b)':power*(power-1)*(power-2)/6*(-24/power)**3});
}

// P3. For positive elapsed times, the physical root of e^(0.3T) must exceed one.
{
  check('P3-2020-01-Q01',{'(a)':900/(2+1),'(b)':log(420/(900-2*420))/.12});
  check('P3-2020-10-Q02',{'(b)':10**(.0646*30+1.478)});
  check('P3-2021-06-Q05',{'(b)':10**(.32+.03*6)*log(10)*.03});
  check('P3-2021-06-Q08',{'(a)':600/(1+2),'(b)':600,'(e)':log((41+sqrt(41**2-16))/2)/.3});
  check('P3-2021-10-Q03',{'(c)':40-30*exp(-Infinity)});
  check('P3-2021-10-Q07',{'(a)':10**(1.93*log10(45)+.684)});
  check('P3-2022-01-Q04',{'(b)':log(200/(2.4*(80-50)))/.15,'(c)':80*2.4/2.4});
  check('P3-2022-10-Q08',{'(c)':2*15/(41+Math.hypot(16,30))-5});
  check('P3-2023-01-Q10',{'(a)':350/(9+1)});
  check('P3-2023-06-Q07',{'(c)':log(24)/(.6+log(4)/8)});
  check('P3-2023-10-Q04',{'(a)':125-32,'(b)':log((125-32)/(125-100))/.109});
  check('P3-2023-10-Q09',{'(a)':0-1});
}
// P3. Cross-check the simple scalars from editorial/v18 against model parameters.
{
  check('P3-2024-01-Q03',{'(b)':(log10(45000)-1.04)/.38});
  const B=log((18-10)/(16-10))/45;
  check('P3-2024-01-Q05',{'(a)':18-10,'(b)':B,'(c)':-8*B*exp(-2*B)});
  check('P3-2024-01-Q06',{'(c)':PI-asin((sqrt(37)-1)/6)});
  check('P3-2024-06-Q06',{'(b)':5**3/6+(10-8)*5/2});
  check('P3-2024-06-Q08',{'(a)':log(1.5/.5)/.02});
  check('P3-2024-10-Q04',{'(a)':10**2});
  check('P3-2024-10-Q06',{'(a)':(6-21/(2*2+3))**2+5});
  check('P3-2024-10-Q08',{'(a)':32+40-20,'(b)':32,'(c)':log(18/8)/.7});
  check('P3-2025-01-Q02',{'(a)':10**1,'(b)':(log10(25)-1)/.03});
  check('P3-2025-01-Q05',{'(a)':280+24,'(c)':log(280/(144-24))/.05});
  check('P3-2025-01-Q09',{'(a)':exp(0)/4});
  check('P3-2025-06-Q01',{'(a)':4-(2/(3+1))**2});
  const k=log((75-21)/(25-21))/5;
  check('P3-2025-06-Q06',{'(a)':75-21,'(b)':k,'(c)':log(54*k/9)/k});
  const dose=30*exp(-.2*8);
  check('P3-2025-06A-Q09',{'(a)':dose,'(c)':log((dose+20)/10)/.2});
}
assert.equal(checked.size,Object.keys(mathKeys).length);
console.log('PASS',total,'numeric results and all printed part marks in',checked.size,'real maths questions');
