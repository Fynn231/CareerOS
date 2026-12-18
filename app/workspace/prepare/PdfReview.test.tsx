import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect,it,vi } from 'vitest';
import { PdfReview } from './PdfReview';
vi.mock('./review-action',()=>({reviewPdf:vi.fn()}));

it('shows the weighted review only for an exact match and stages rollback explicitly',async()=>{
  const user=userEvent.setup(), choose=vi.fn();
  const doc={id:'v1',friendly_name:'Cloud',version_label:'one',sha256:'a'.repeat(64),owner_id:'owner',
    object_path:'file',mime_type:'application/pdf',size_bytes:2,created_at:'',original_filename:'cv.pdf',skill_tags:[]};
  const current={...doc,id:'v2',sha256:'b'.repeat(64)};
  const first={document_id:doc.id,revision:1,application_id:'job',reviewed_at:'2026-01-01',digest:doc.sha256};
  const history=[{...first,revision:2,document_id:current.id,digest:current.sha256},first];
  const props={history,choose,documents:[doc,current],application:'job'};
  const view=render(<PdfReview {...props} selected={{...current,sha256:doc.sha256}}/>);
  await user.click(screen.getByText(/Review the PDF and/));
  expect(screen.queryByText(/self-review/)).toBeNull();
  expect(screen.getByRole('button',{name:'Approve selected PDF'})).toBeEnabled();
  expect(screen.getAllByRole('checkbox').every(c=>!c.hasAttribute('checked'))).toBe(true);
  view.rerender(<PdfReview {...props} selected={current}/>);
  await user.click(screen.getByText(/Optional résumé/));
  for (const select of screen.getAllByRole('combobox')) await user.selectOptions(select,'1');
  expect(screen.getByText(/100 \/ 100/)).toBeVisible();
  await user.selectOptions(screen.getByLabelText(/Factual integrity/),'0.5');
  expect(screen.queryByText(/ \/ 100/)).toBeNull();
  expect(screen.getByText(/Resolve factual/)).toBeVisible();
  await user.click(screen.getByText('Choose review 1'));
  expect(choose).toHaveBeenCalledWith('v1');
});
