import {funds,preset,scenarios,stress} from './resilience.js';
const money = x => x.toLocaleString('en-IN',{style:'currency',currency:'INR'});
const percent = x => (100*x).toFixed(2)+'%';
const get = id => document.getElementById('lab-'+id);
export function setupLab(refresh) {
    let scenario=preset(0);
    const select=get('select');
    scenarios.forEach(([name],i)=>select.add(new Option(name,i)));
    select.add(new Option('Custom shocks','custom'));
    function sliders(){
        get('controls').replaceChildren(...funds.map(fund=>{
            const label=document.createElement('label');
            const slider=document.createElement('input');
            const value=document.createElement('strong');
            slider.type='range'; slider.min=-100; slider.max=100;
            slider.value=scenario.shocks[fund]; value.textContent=slider.value+'%';
            slider.setAttribute('aria-label',fund+' price change in percent');
            slider.oninput=()=>{
                select.value='custom';
                scenario.name='Custom shocks';
                scenario.shocks[fund]=Number(slider.value);
                value.textContent=slider.value+'%';
                refresh();
            };
            label.append(fund,slider,value);
            return label;
        }));
    }
    sliders();
    select.onchange=()=>{
        if(select.value==='custom')get('details').open=true;
        else {scenario=preset(Number(select.value));sliders();}
        refresh();
    };
    get('reset').onclick=()=>{select.value='0';select.onchange()};
    return {
        scenario:()=>scenario,
        render(all,active,coverage){
            get('status').textContent=coverage;
            get('output').hidden=!all;
            if(!all)return;
            const results=Object.entries(all).map(([key,basket])=>({key,basket,...stress(basket,scenario)}));
            get('cards').replaceChildren(...results.map(r=>{
                const card=document.createElement('article');
                card.classList.toggle('selected',r.key===active);
                const title=document.createElement('span');
                title.textContent=r.basket.title;
                const end=document.createElement('strong');
                end.textContent=money(r.end);
                const delta=document.createElement('b');
                delta.textContent=money(r.change)+'  ('+percent(r.rate)+')';
                delta.style.color=r.change<0?'#9b1943':'#00665c';
                card.append(title,end,delta);
                return card;
            }));
            const r=results.find(x=>x.key===active);
            get('heading').textContent=r.basket.title+' · Change by holding';
            get('rows').replaceChildren(...r.rows.filter(row=>row.before>0).sort((a,b)=>a.change-b.change).map(row=>{
                const tr=document.createElement('tr');
                for (const cell of [row.name,money(row.before),row.shock+'%',money(row.change)]){
                    const td=document.createElement('td');td.textContent=cell;tr.append(td);
                }
                return tr;
            }));
            const recovery=r.recovery===null?'Full loss. Recovery requires new capital.':r.change<0?
                'A '+percent(r.recovery)+' gain on the remaining portfolio would restore the starting amount.':'No recovery needed.';
            get('insight').textContent=money(r.basket.cashRemainder)+' stays in cash. '+recovery+' '+
                (r.breach===null?'No single holding can lose 10% of the budget alone.':
                'With other prices flat, a '+percent(r.breach)+' fall in '+r.largest+' would cost 10% of the budget.');
        }
    };
}
