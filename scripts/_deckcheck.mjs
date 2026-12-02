import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('file:///D:/ICHSAN/Prototype/minegis/proposal/index.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(1000);
const issues = await p.evaluate(() => {
  const slides=[...document.querySelectorAll('.slide')];
  const out=[];
  slides.forEach((s,i)=>{
    slides.forEach((x,j)=>x.classList.toggle('active', i===j));
    const r=s.getBoundingClientRect();
    const bad=[...s.querySelectorAll('*')].filter(el=>{
      const b=el.getBoundingClientRect();
      return b.width>0 && (b.right>r.right+2 || b.bottom>r.bottom+2 || b.left<r.left-2 || b.top<r.top-2);
    }).slice(0,5).map(el=>({tag:el.tagName,cls:String(el.className).slice(0,40),right:Math.round(el.getBoundingClientRect().right),bottom:Math.round(el.getBoundingClientRect().bottom),text:(el.textContent||'').trim().slice(0,30)}));
    out.push({i:i+1, sw:s.scrollWidth, sh:s.scrollHeight, bad});
  });
  return out;
});
console.log(JSON.stringify(issues,null,2));
await p.screenshot({ path: '.smoke/proposal-cover.png' });
await b.close();
