// Spike the hoopoe: a pixel mascot whose crest is a price chart.
const PALETTE = {
  dark: { f: '#FF7A72', fl: '#FFB3A6', fd: '#C93A3A', tip: '#5A0D12', cr: '#FBF3EC', j: '#4E3034', jh: '#7A5250', jd: '#352023', bk: '#D8B7A6',
    y: '#FFD23F', leg: '#A98F8B', cof: '#8A4B2A', cofl: '#B87445', ice: '#F3D9C2', cup: '#E9DAD2', pupil: '#1E0B0C', cheek: '#F0504F', empty: '#24100F', b1: '#C01016', b2: '#FF4146' },
  light: { f: '#F0645C', fl: '#F99A8E', fd: '#C22B2B', tip: '#4A080C', cr: '#FFFFFF', j: '#4A2C30', jh: '#75504E', jd: '#2E1A1C', bk: '#A67F6E',
    y: '#F2B705', leg: '#7A5E5A', cof: '#7A3F22', cofl: '#A8663A', ice: '#F3D9C2', cup: '#C9AFA6', pupil: '#1E0B0C', cheek: '#D93636', empty: '#F1E2DD', b1: '#9A0B10', b2: '#E1141A' },
};

// Draws the bird on a grid of C-sized cells whose cell (0,0) sits at ox,oy. `view` crops it to [x0, y0, x1, y1].
export function mascotArt(k, { C, ox, oy, view = [0, 0, 99, 99] }) {
  const K = PALETTE[k.theme], { c } = k, S = +(C * 0.855).toFixed(2), g = new Map();
  const set = (x, y, fill, t = 'b') => g.set(`${x},${y}`, { x, y, fill, t });
  const sq = (x, y, fill, cls) => x < view[0] || y < view[1] || x > view[2] || y > view[3] ? '' : `<rect x="${ox + x * C}" y="${oy + y * C}" width="${S}" height="${S}" rx="${C * 0.2}" fill="${fill}"` +
    // White plumage needs an outline to show on the light card.
    `${k.theme === 'light' && fill === K.cr ? ` stroke="${c.border}" stroke-width="1.2"` : ''}${cls ? ` class="${cls}"` : ''}/>`;
  // tail
  for(let i=0;i<9;i++)for(let w=0;w<4;w++)set(11-i,36+Math.floor(i*.75)+w,(i%4<2)?K.cr:K.tip);
  // jacket
  for(let y=27;y<=43;y++)for(let x=8;x<=31;x++){const d=((x+.5-19.5)/9.6)**2+((y+.5-35)/8.6)**2;if(d<=1)set(x,y,(y-28)%4==0?K.jd:(y-28)%4==1&&x<22?K.jh:K.j)}
  for(let y=28;y<=42;y++)if(g.has('23,'+y))set(23,y,K.leg);
  // wing stripes on the back
  for(let y=31;y<=38;y++)for(let x=10;x<=17;x++){if(((x-13.5)/4.2)**2+((y-34.5)/4.2)**2<=1)set(x,y,(x+y)%4<2?K.cr:K.tip)}
  // head
  for(let y=12;y<=28;y++)for(let x=11;x<=29;x++){const d=((x+.5-20.5)/7.6)**2+((y+.5-20.5)/7.4)**2;if(d<=1)set(x,y,(x-20.5)+(y-20.5)>5.5?K.fl:(x-20.5)+(y-20.5)<-7?K.fd:K.f)}
  // collar
  for(let x=14;x<=27;x++){set(x,27,K.jh);set(x,28,K.j)}
  // eye + cheek
  for(let x=21;x<=25;x++)for(let y=16;y<=20;y++)if(Math.abs(x-23)+Math.abs(y-18)<4)set(x,y,K.cr);for(let x=22;x<=24;x++)for(let y=17;y<=19;y++)set(x,y,K.pupil,'eye');set(24,17,'#FFFFFF','eye');
  set(22,23,K.cheek);set(23,23,K.cheek);
  // beak (long, curved)
  [[28,20],[29,20],[30,20],[31,21],[32,21],[33,22],[34,22],[35,23],[28,21],[29,21],[30,21],[32,22]].forEach(([x,y])=>set(x,y,K.bk));
  // legs
  for(const x of[17,22]){for(let y=43;y<=45;y++)set(x,y,K.leg);for(let q=-1;q<3;q++)set(x+q,46,K.leg)}
  // cup, straw
  for(let y=24;y<=29;y++)set(36,y,K.y);
  for(let x=32;x<=39;x++)set(x,29,K.cr);
  for(let y=30;y<=39;y++)for(let x=(y>35?33:32);x<=(y>35?38:39);x++){const e=x==(y>35?33:32)||x==(y>35?38:39)||y==39;set(x,y,e?K.cup:y<32?K.empty:(x+y)%5==0?K.cofl:K.cof,!e&&y>=32?'cof':'b')}
  for(const[x,y]of[[34,32],[35,32],[34,33],[35,33],[37,34],[36,34],[36,35],[37,35]])set(x,y,K.ice,'cof');
  // arm
  for(let i=0;i<9;i++)for(let w=0;w<3;w++)set(25+i,33+w,w==0?K.jh:w==2?K.jd:K.j);for(const y of[33,34,35]){set(31,y,K.f);set(32,y,K.fl);set(33,y,K.f)}
  // crest: [x, bottom, top] of each price bar
  [[7,23,17],[9,21,12],[11,18,14],[13,16,7],[15,14,4],[17,13,8],[19,13,1],[21,13,5],[23,14,10]].forEach(([x, bottom, top], i) => {
    let s = '';
    for (let y = top; y <= bottom; y++) for (let w = 0; w < 2; w++)
      s += sq(x + w, y, y < top + 2 ? K.tip : i === 7 ? K.y : y === top + 2 ? K.cr : i % 2 ? K.b1 : K.b2);
    k.add(`<g class="${k.anim('crest', 1.6 + i * 0.1)}">${s}</g>`);
  });
  const layer = { cof: '', eye: '' };
  for (const p of g.values()) {
    if (p.t !== 'b') layer[p.t] += sq(p.x, p.y, p.fill);
    else k.add(sq(p.x, p.y, p.fill, k.anim('pop', Math.round(((46 - p.y) * 0.03 + Math.abs(p.x - 20) * 0.012) * 12.5) / 12.5)));
  }
  k.add(`<g class="${k.anim('sip', 0)}">${layer.cof}</g><g class="${k.anim('eye', 0)}">${layer.eye}</g>`);
}
