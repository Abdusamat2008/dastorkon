# Обложки и фото демо-заведений: снимки их же планов (нужны python playwright и запущенный сервер на :3000).
import json, re
from playwright.sync_api import sync_playwright
JS = """async ({f,x,y,w,h,W,H}) => {
  const { planBody } = await import('/js/plan.js');
  const plain = { ...f, elements: f.elements.map(e => ({ ...e, bookable: false, label: e.type === 'text' ? e.label : '' })) };
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${W}" height="${H}" style="display:block;background:#e9e5de">${planBody(plain)}</svg>`;
  document.body.style.margin = 0;
}"""
with sync_playwright() as p:
    b = p.chromium.launch(); page = b.new_page(viewport={'width':1200,'height':800})
    page.goto('http://localhost:3000/', wait_until='networkidle')
    venues = page.request.get('http://localhost:3000/api/venues').json()['venues']
    for v in [v for v in venues if v.get('demo')]:
        venue = page.request.get('http://localhost:3000/api/venues/' + v['id']).json()['venue']
        key = re.search(r'cover_(\w+)\.jpg', venue['cover']).group(1); f = venue['floors'][0]
        W_, H_ = f['w'], f['h']
        views = {f'cover_{key}': [W_*.08, H_*.08, W_*.84, H_*.5, 960, 480],
                 f'post_{key}_1': [0, (H_-W_)/2, W_, W_, 600, 600],
                 f'post_{key}_2': [30, 40, H_*.55, H_*.55, 600, 600],
                 f'post_{key}_3': [W_-H_*.6-20, H_*.35, H_*.6, H_*.6, 600, 600]}
        for name, (x,y,w,h,W,H) in views.items():
            page.set_viewport_size({'width':W,'height':H})
            page.evaluate(JS, {'f':f,'x':x,'y':y,'w':w,'h':h,'W':W,'H':H})
            page.wait_for_load_state('networkidle'); page.wait_for_timeout(400)
            page.screenshot(path=f'public/demo/{name}.jpg', type='jpeg', quality=78)
    b.close()
