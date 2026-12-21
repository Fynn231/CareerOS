import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect,it,vi } from 'vitest';
import { FictionalPortal } from './FictionalPortal';
import { submitFictional,captureFictional } from './portal-actions';
vi.mock('./portal-actions',()=>({submitFictional:vi.fn(async()=>({})),captureFictional:vi.fn(async()=>({}))}));

const listing={job:'a',label:'Copper Kite · PDF v1',document:'b',digest:'a'.repeat(64),approved:true,grants:['local']};
const props={listings:[listing],city:{value:'North Bay',revision:2},receipts:[]};

it('prefills without submitting and clears choices when permission changes',async()=>{
 const user=userEvent.setup();
 render(<FictionalPortal {...props}/>);
 await user.click(screen.getByText('Preview filled form'));
 expect(screen.getByLabelText('City from My facts')).toHaveValue('North Bay');
 expect(screen.getByText('Submit to fictional portal')).toBeDisabled();
 await user.selectOptions(screen.getByLabelText('Local permission'),'local');
 await user.click(screen.getByLabelText(/Copper Kite/));
 await user.click(screen.getByLabelText(/I reviewed/));
 await user.selectOptions(screen.getByLabelText('Local permission'),'');
 expect(screen.getByLabelText(/I reviewed/)).not.toBeChecked();
 expect(screen.getByLabelText(/Copper Kite/)).not.toBeChecked();
 expect(submitFictional).not.toHaveBeenCalled();
 expect(captureFictional).not.toHaveBeenCalled();
});

it('supports receipt recovery without an active grant or a second submission',async()=>{
 const user=userEvent.setup();
 render(<FictionalPortal {...props} listings={[]} receipts={[{id:'r',application_id:'a',version_label:'v1',captured_at:null}]}/>);
 await user.click(screen.getByText('Record local receipt'));
 expect(captureFictional).toHaveBeenCalledOnce();
 expect(submitFictional).not.toHaveBeenCalled();
});
