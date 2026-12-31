// Percentage price shocks, in the same units as the slider and the printed report.
export const scenarios = [
    ['Equity selloff, metals rally', [-30,-35,-40,-35,-30,15,5,3,0,-30,-20]],
    ['Broad market crash', [-30,-35,-40,-35,-35,-15,-25,-8,0,-35,-30]],
    ['Pharma falls, gold rises', [0,0,0,0,0,20,0,0,0,0,-30]],
    ['Gold falls, pharma rises', [0,0,0,0,0,-30,0,0,0,0,20]],
    ['Rising yields and weaker equities', [-10,-12,-15,-12,-14,-5,-10,-7,0,-14,-8]],
    ['No change', Array(11).fill(0)]
];
export const funds = ['NiftyBees','JuniorBees','BankBees','Mid150Bees','Nasdaq100','GoldBees','SilverBees','GSec10Yr','LiquidBees','ITBees','PharmaBees'];
export function preset(i) {
    const [name, values] = scenarios[i];
    return {name, shocks:Object.fromEntries(funds.map((fund,j)=>[fund,values[j]]))};
}
export function stress(basket, scenario) {
    const capital = Math.round(basket.amount*100);
    const cash = Math.round(basket.cashRemainder*100);
    const rows = basket.rows.map(({name,value})=>{
        const shock = scenario.shocks[name];
        if (!Number.isInteger(shock) || Math.abs(shock)>100) throw Error('Invalid shock for '+name);
        const before = Math.round(value*100);
        const after = Math.round(before*(100+shock)/100);
        return {name,shock,before:before/100,after:after/100,change:(after-before)/100};
    });
    if (capital<=0 || cash<0 || rows.reduce((s,r)=>s+Math.round(r.before*100),cash)!==capital)
        throw Error('Basket does not reconcile');
    const end = rows.reduce((s,r)=>s+Math.round(r.after*100),cash);
    const largest = rows.reduce((a,b)=>b.before>a.before?b:a,{before:0});
    return {name:scenario.name,rows,end:end/100,change:(end-capital)/100,rate:(end-capital)/capital,
        recovery:end<=0?null:Math.max(0,(capital-end)/end),
        largest:largest.name,breach:largest.before>=capital/1000?capital/1000/largest.before:null};
}
