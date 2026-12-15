/* Translate a bounded LaTeX math subset into inert, native MathML. */
const mathSymbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',nu:'ν',
  xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',
  Lambda:'Λ',Pi:'Π',Sigma:'Σ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',cdot:'·',times:'×',div:'÷',pm:'±',mp:'∓',
  le:'≤',leq:'≤',ge:'≥',geq:'≥',ne:'≠',neq:'≠',approx:'≈',sim:'∼',equiv:'≡',in:'∈',notin:'∉',
  subset:'⊂',subseteq:'⊆',cup:'∪',cap:'∩',infty:'∞',to:'→',rightarrow:'→',leftarrow:'←',
  leftrightarrow:'↔',Rightarrow:'⇒',iff:'⇔',forall:'∀',exists:'∃',partial:'∂',nabla:'∇',
  sum:'∑',prod:'∏',int:'∫',oint:'∮',ldots:'…',cdots:'⋯',langle:'⟨',rangle:'⟩',vert:'|',Vert:'‖'};
const mathFunctions=new Set(['sin','cos','tan','arcsin','arccos','arctan','log','ln','exp','lim','max','min','det']);

class MathMarkup{
  constructor(source){
    if(source.length>9000)throw new Error('Equation exceeds 9,000 characters.');
    this.source=source;this.at=0;
    this.space();
  }
  tag(name,...children){
    const node=document.createElementNS('http://www.w3.org/1998/Math/MathML',name);
    for(const child of children)node.append(child);
    return node;
  }
  space(){while(this.at<this.source.length&&/\s/.test(this.source[this.at]))this.at++;}
  fail(text){throw new Error(text+' near character '+(this.at+1)+'.');}
  rawGroup(){
    this.space();
    if(this.source[this.at++]!=='{')this.fail('Expected a braced group');
    let depth=1,start=this.at;
    while(this.at<this.source.length){
      const char=this.source[this.at++];
      if(char==='\\'){this.at++;continue;}
      if(char==='{')depth++;
      if(char==='}'&&!--depth)return this.source.slice(start,this.at-1);
    }
    this.fail('Unclosed group');
  }
  sequence(end,depth=0){
    if(depth>40)this.fail('Equation is nested too deeply');
    const out=this.tag('mrow');this.space();
    while(this.at<this.source.length&&this.source[this.at]!==end){
      let base=this.atom(depth+1);this.space();
      let sub=null,sup=null;
      while(this.source[this.at]==='_'||this.source[this.at]==='^'){
        const operation=this.source[this.at++];
        const next=this.atom(depth+1);
        if(operation==='_'){if(sub)this.fail('Duplicate subscript');sub=next;}
        else{if(sup)this.fail('Duplicate superscript');sup=next;}
        this.space();
      }
      if(sub&&sup)base=this.tag('msubsup',base,sub,sup);
      else if(sub)base=this.tag('msub',base,sub);
      else if(sup)base=this.tag('msup',base,sup);
      out.append(base);
    }
    return out;
  }
  atom(depth){
    this.space();
    if(depth>42)this.fail('Equation is nested too deeply');
    const char=this.source[this.at++];
    if(!char)this.fail('Expected a mathematical expression');
    if(char==='{'){
      const row=this.sequence('}',depth);
      if(this.source[this.at++]!=='}')this.fail('Unclosed group');
      return row;
    }
    if(char==='}'||char==='_'||char==='^')this.fail('Unexpected '+char);
    if(char==='\\')return this.command(depth);
    if(/\d/.test(char)){
      const rest=this.source.slice(this.at).match(/^\d*(?:\.\d+)?/)[0];this.at+=rest.length;
      return this.tag('mn',char+rest);
    }
    return this.tag(/[A-Za-z]/.test(char)?'mi':'mo',char==='-'?'−':char);
  }
  command(depth){
    const name=this.source.slice(this.at).match(/^[A-Za-z]+|^./)?.[0];
    if(!name)this.fail('Incomplete command');
    this.at+=name.length;
    if(['frac','dfrac','tfrac','binom'].includes(name)){
      const left=this.atom(depth+1),right=this.atom(depth+1),node=this.tag('mfrac',left,right);
      if(name!=='binom')return node;
      node.setAttribute('linethickness','0');
      return this.tag('mrow',this.tag('mo','('),node,this.tag('mo',')'));
    }
    if(name==='sqrt'){
      this.space();
      if(this.source[this.at]!=='[')return this.tag('msqrt',this.atom(depth+1));
      this.at++;const root=this.sequence(']',depth+1);
      if(this.source[this.at++]!==']')this.fail('Unclosed root index');
      return this.tag('mroot',this.atom(depth+1),root);
    }
    if(['text','mathrm','mathbf','mathit','operatorname'].includes(name)){
      if(name==='text'||name==='operatorname')return this.tag(name==='text'?'mtext':'mi',this.rawGroup());
      const content=this.atom(depth+1);content.setAttribute('mathvariant',
        ({mathrm:'normal',mathbf:'bold',mathit:'italic'})[name]);return content;
    }
    if(['left','right','big','Big','bigg','Bigg'].includes(name)){
      this.space();if(this.source[this.at]==='.'){this.at++;return this.tag('mrow');}
      const delimiter=this.atom(depth+1);delimiter.setAttribute('stretchy','true');return delimiter;
    }
    if(['overline','bar','hat','vec','dot','ddot','underline'].includes(name)){
      const glyph=({overline:'¯',bar:'¯',hat:'^',vec:'→',dot:'˙',ddot:'¨',underline:'_'})[name];
      return this.tag(name==='underline'?'munder':'mover',this.atom(depth+1),this.tag('mo',glyph));
    }
    if(name==='begin')return this.matrix(depth);
    if(Object.hasOwn(mathSymbols,name))return this.tag(/[α-ωΑ-Ω]/u.test(mathSymbols[name])?'mi':'mo',mathSymbols[name]);
    if(mathFunctions.has(name)){const node=this.tag('mi',name);node.setAttribute('mathvariant','normal');return node;}
    if([',',':',';','!',' '].includes(name)){const node=this.tag('mspace');node.setAttribute('width',name==='!'?'0em':'.2em');return node;}
    if(['{','}','_','%','$','#','&','|'].includes(name))return this.tag('mo',name);
    this.fail('Unsupported command \\'+name);
  }
  matrix(depth){
    const env=this.rawGroup();
    const brackets={matrix:['',''],pmatrix:['(',')'],bmatrix:['[',']'],Bmatrix:['{','}'],vmatrix:['|','|'],
      Vmatrix:['‖','‖'],cases:['{',''],aligned:['',''],array:['','']};
    if(!Object.hasOwn(brackets,env))this.fail('Unsupported environment '+env);
    if(env==='array')this.rawGroup();
    const suffix='\\end{'+env+'}',stop=this.source.indexOf(suffix,this.at);
    if(stop<0)this.fail('Unclosed matrix');
    const raw=this.source.slice(this.at,stop);this.at=stop+suffix.length;
    const table=this.tag('mtable'),rows=raw.split(/\\\\/);
    if(rows.length>30)this.fail('Too many matrix rows');
    for(const row of rows){
      const parts=row.split('&');
      if(parts.length>30)this.fail('Too many matrix columns');
      const record=this.tag('mtr');
      for(const content of parts){
        const nested=new MathMarkup(content);
        record.append(this.tag('mtd',nested.sequence(undefined,depth+1)));
      }
      table.append(record);
    }
    const [left,right]=brackets[env];
    return this.tag('mrow',...(left?[this.tag('mo',left)]:[]),table,...(right?[this.tag('mo',right)]:[]));
  }
  render(display){
    const expression=this.sequence(undefined);
    if(this.at<this.source.length)this.fail('Unexpected content');
    const root=this.tag('math',expression);
    if(display)root.setAttribute('display','block');
    root.setAttribute('aria-label',this.source);
    return root;
  }
}

function hydrateEquations(host){
  for(const node of host.querySelectorAll('[data-local-math]')){
    try{node.replaceChildren(new MathMarkup(node.dataset.localMath).render(node.classList.contains('math-block')));}
    catch(error){node.textContent=error.message;node.classList.add('math-error');node.title=node.dataset.localMath;}
  }
}
