const crmNames = { company:'Company', contact:'Contact', client:'Client', deal:'Lead or deal',
  stage:'Pipeline stage', note:'Note', communication:'Communication', followup:'Follow-up',
  task:'Client task', document:'Document', association:'Project or invoice' };
const crmLabels = { name:'Name', close_date:'Expected or actual close date', deal_type:'Record type',
  currency:'Currency code', scale:'Decimal places', amount:'Value', file:'Vault file', done:'Completed' };
const crmLabel = key => crmLabels[key] || key[0].toUpperCase()+key.slice(1);

class CRMEditor {
  constructor(workspace) { this.work=workspace; this.forms=new ProjectEditor(workspace); }

  form(kind, row=null, owner=null, settings={}) {
    const title=(row?'Edit ':'New ')+crmNames[kind].toLowerCase(), details=this.work.state.schema[kind];
    const setup=this.forms.form('crm-record-form',title,'<div data-record-fields></div>',row?'Save record':'Create record');
    const fields=setup.form.querySelector('[data-record-fields]'), values={...row,...settings};
    const nodes={};
    let selectedFile=null;
    for(const [field,type] of Object.entries(details)){
      const label=projectNode('label',crmLabel(field));
      let input;
      if(this.work.state.schema[type]||this.work.state.options[type]||['project','invoice'].includes(type)){
        input=projectNode('select');
        let options=this.work.state.schema[type]?this.work.records(type):
          this.work.state.external[type]||this.work.state.options[type]?.map(value=>({id:value,name:value}))||[];
        const optional=!['stage','deal_type','outcome','channel'].includes(type);
        if(optional)input.add(new Option('None',''));
        for(const item of options)input.add(new Option(item.name,item.id));
      } else if(type==='long') {
        input=projectNode('textarea');input.maxLength=10000;
      } else {
        input=projectNode('input');
        if(type==='check')input.type='checkbox';
        else if(type==='date'||type==='required_date')input.type='date';
        else if(type==='attachment'){
          input.type='file';input.required=!row?.file;
          input.onchange=()=>{selectedFile=input.files[0]||null;};
          if(row?.file)label.append(projectNode('small','Current file: '+row.file));
        } else if(['scale','order'].includes(type)){
          input.type='number';input.min=0;input.step=1;input.max=type==='scale'?3:10000;
        } else if(type==='money')input.inputMode='decimal';
      }
      input.name=field;
      if(['required','required_date','currency'].includes(type))input.required=true;
      if(type==='currency')input.maxLength=3;
      if(type==='check')input.checked=Boolean(values[field]);
      else if(type!=='attachment' && values[field]!==undefined && values[field]!==null)input.value=type==='money'
        ? financeDecimal(values[field],values.scale||0):values[field];
      else if(type==='required_date')input.value=projectDate();
      else if(type==='scale')input.value='2';
      else if(type==='order')input.value='100';
      label.append(input);fields.append(label);nodes[field]=input;
    }
    this.forms.submit(setup,async()=>{
      const clean={};
      for(const [key,type] of Object.entries(details)){
        const value=nodes[key];
        if(type==='attachment'){
          clean[key]=selectedFile?(await upload(selectedFile)).name:row?.file;
        }else if(type==='check')clean[key]=value.checked;
        else if(type==='project'||type==='invoice')clean[key]=Number(value.value)||null;
        else if(type==='order'||type==='scale')clean[key]=Number(value.value);
        else clean[key]=value.value;
      }
      await this.work.save(kind,clean,row,owner);
    });
    if(row)this.forms.deleteButton(setup,'Delete record','Delete this CRM record and its related records?',
      ()=>this.work.mutate('delete',{id:row.id},true));
    setup.form.querySelector('input,select,textarea')?.focus();
  }
}
