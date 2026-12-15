/* Deterministic arithmetic shared by the scientific tool and calculation documents. */
function calculateExpression(source,angles='deg',variables=new Map()){
  if(!source.trim()||source.length>500)throw new Error('Enter an expression up to 500 characters.');
  const input=source.replace(/\s+/g,'').replace(/×/g,'*').replace(/÷/g,'/').replace(/π/g,'pi');
  let cursor=0;
  const fail=()=>{throw new Error('Could not understand this calculation.');};
  const take=token=>{
    if(input[cursor]!==token)return false;
    cursor++;return true;
  };
  const toRadians=value=>angles==='deg'?value*Math.PI/180:value;
  const fromRadians=value=>angles==='deg'?value*180/Math.PI:value;
  const functions={
    sqrt:Math.sqrt,abs:Math.abs,sin:value=>Math.sin(toRadians(value)),
    cos:value=>Math.cos(toRadians(value)),tan:value=>Math.tan(toRadians(value)),
    asin:value=>fromRadians(Math.asin(value)),acos:value=>fromRadians(Math.acos(value)),
    atan:value=>fromRadians(Math.atan(value)),ln:Math.log,log:Math.log10,exp:Math.exp,
    round:Math.round,floor:Math.floor,ceil:Math.ceil
  };
  function atom(){
    if(take('(')){
      const value=expression();
      if(!take(')'))fail();
      return value;
    }
    const rest=input.slice(cursor);
    const literal=rest.match(/^0(?:x[0-9a-f]+|b[01]+|o[0-7]+)/i);
    if(literal){
      cursor+=literal[0].length;
      if(!Number.isSafeInteger(Number(literal[0])))fail();
      return Number(literal[0]);
    }
    const number=rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
    if(number){cursor+=number[0].length;return Number(number[0]);}
    const identifier=rest.match(/^[a-z_][a-z0-9_]*/i);
    if(!identifier)fail();
    const name=identifier[0].toLowerCase();
    cursor+=name.length;
    if(variables.has(name))return variables.get(name);
    if(name==='pi')return Math.PI;
    if(name==='e')return Math.E;
    if(!Object.hasOwn(functions,name)||!take('('))fail();
    const value=expression();
    if(!take(')'))fail();
    return functions[name](value);
  }
  function unary(){
    if(take('-'))return -unary();
    if(take('+'))return unary();
    const base=atom();
    return take('^')?base**unary():base;
  }
  function term(){
    let value=unary();
    while(cursor<input.length){
      if(take('*'))value*=unary();
      else if(take('/'))value/=unary();
      else if(take('%'))value%=unary();
      else break;
    }
    return value;
  }
  function expression(){
    let value=term();
    while(cursor<input.length){
      if(take('+'))value+=term();
      else if(take('-'))value-=term();
      else break;
    }
    return value;
  }
  const result=expression();
  if(cursor!==input.length)fail();
  if(!Number.isFinite(result))throw new Error('The result is not a finite number.');
  return Number(result.toPrecision(14));
}
