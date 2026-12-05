// يفحص أن كود الصفحات يشتغل في متصفح أندرويد القديم (ES2019 — WebView/Chrome أقدم من 80):
// يطلع كل استخدام لـ ?. و ?? و ??= ||= &&= وحقول الكلاس و BigInt و فواصل الأرقام 1_000
// <script data-feature-test> = فحص متعمّد لدعم المتصفح (يفشل بالقديم عن قصد) — ما يُفحص
// الاستخدام: node tools/check-old-android.cjs index-compat.html room-compat.js events.js   (يحتاج: npm i --no-save acorn acorn-walk)
const fs=require('fs');const req=n=>{try{return require(n)}catch(e){return require((process.env.ACORN_DIR||'/opt/node-tools/node_modules/')+n)}};
const acorn=req('acorn'),walk=req('acorn-walk');
let bad=0;
for(const f of process.argv.slice(2)){
  const src=fs.readFileSync(f,'utf8');const chunks=[];
  if(/\.js$/.test(f)) chunks.push({code:src,line:1});
  else{ const re=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi;let m;
    while((m=re.exec(src))){ const a=m[1]; if(/\bsrc=/.test(a)||/\bdata-feature-test\b/.test(a)||/type=["']?(application\/(ld\+)?json|text\/(template|plain)|module)/i.test(a)) continue;
      chunks.push({code:m[2],line:src.slice(0,m.index+m[0].indexOf('>')+1).split('\n').length}); } }
  for(const c of chunks){ let ast;
    try{ast=acorn.parse(c.code,{ecmaVersion:'latest',sourceType:'script',allowReturnOutsideFunction:true,locations:true})}
    catch(e){console.log(`${f}:${c.line+e.loc.line-1}  ما ينقرأ أصلًا: ${e.message}`);bad++;continue}
    const hit=(n,what)=>{const L=c.line+n.loc.start.line-1;const ln=c.code.split('\n')[n.loc.start.line-1];
      console.log(`${f}:${L}:${n.loc.start.column+1}  ${what}  «${ln.slice(n.loc.start.column,n.loc.start.column+60)}»`);bad++};
    walk.full(ast,n=>{
      if(n.type==='ChainExpression')hit(n,'?.');
      else if(n.type==='LogicalExpression'&&n.operator==='??')hit(n,'??');
      else if(n.type==='AssignmentExpression'&&/^(\?\?|\|\||&&)=$/.test(n.operator))hit(n,n.operator);
      else if(n.type==='PropertyDefinition'||n.type==='PrivateIdentifier'||n.type==='StaticBlock')hit(n,'class field');
      else if(n.type==='Literal'&&(n.bigint||/_/.test(n.raw||'')&&typeof n.value==='number'))hit(n,'bigint/1_000');
      else if(n.type==='MetaProperty'&&n.meta.name==='import')hit(n,'import.meta');
      else if(n.type==='ImportExpression')hit(n,'import()');
    });
  }
}
console.log(bad?`✗ ${bad} موضع ما يشتغل بمتصفح أندرويد القديم`:'✓ كل الكود يشتغل بالمتصفحات القديمة (ES2019)');process.exit(bad?1:0);
