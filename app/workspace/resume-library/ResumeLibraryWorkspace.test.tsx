import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ResumeLibraryWorkspace } from './ResumeLibraryWorkspace';
const refresh=vi.hoisted(()=>vi.fn());vi.mock('next/navigation',()=>({useRouter:()=>({refresh})}));
const doc={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',owner_id:'11111111-1111-4111-8111-111111111111',friendly_name:'Synthetic engineering',version_label:'October v1',original_filename:'synthetic.pdf',mime_type:'application/pdf',size_bytes:100,sha256:'a'.repeat(64),object_path:'unused',created_at:'2026-10-22T12:00:00Z',skill_tags:[]};
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,json:async()=>({error:'Synthetic upload failure'})}));});
it('does not expose upload controls for unavailable metadata or Storage',()=>{
 render(<ResumeLibraryWorkspace documents={null} available={false} error="Migration unavailable" />);expect(screen.getByRole('alert')).toHaveTextContent('Migration unavailable');expect(screen.queryByLabelText('Resume file')).not.toBeInTheDocument();
});
it('keeps upload drafts and the explicitly selected file after a failed request',async()=>{
 const user=userEvent.setup();render(<ResumeLibraryWorkspace documents={[]} available error={null}/>);
 await user.type(screen.getByLabelText('Friendly name'),'Synthetic draft');await user.type(screen.getByLabelText('Version label'),'v2');
 const file=new File(['%PDF-1.7'],'synthetic.pdf',{type:'application/pdf'});await user.upload(screen.getByLabelText('Resume file'),file);fireEvent.submit(screen.getByRole('button',{name:'Upload new version'}).closest('form')!);
 expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic upload failure');expect(screen.getByLabelText('Friendly name')).toHaveValue('Synthetic draft');expect((screen.getByLabelText('Resume file') as HTMLInputElement).files?.[0]).toBe(file);expect(refresh).not.toHaveBeenCalled();
});
it('renders DOCX preview as escaped text, not document HTML',async()=>{
 const user=userEvent.setup();vi.mocked(fetch).mockResolvedValue({ok:true,text:async()=>'<script>synthetic</script><img src=x onerror=alert(1)>'} as Response);
 render(<ResumeLibraryWorkspace documents={[{...doc,mime_type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',original_filename:'synthetic.docx'}]} available error={null}/>);
 await user.click(screen.getByRole('button',{name:'DOCX text preview'}));expect(await screen.findByText('<script>synthetic</script><img src=x onerror=alert(1)>')).toBeInTheDocument();expect(document.querySelector('script,img')).toBeNull();expect(screen.getByText(/not Word layout/)).toBeInTheDocument();
});
it('acknowledges upload success before refreshing and clears only the submitted upload draft',async()=>{
 const user=userEvent.setup();vi.mocked(fetch).mockResolvedValue({ok:true,json:async()=>({message:'Synthetic version uploaded.'})} as Response);refresh.mockImplementation(()=>expect(screen.getByRole('status')).toHaveTextContent('Synthetic version uploaded.'));
 render(<ResumeLibraryWorkspace documents={[]} available error={null}/>);await user.type(screen.getByLabelText('Friendly name'),'Synthetic');await user.type(screen.getByLabelText('Version label'),'v1');await user.upload(screen.getByLabelText('Resume file'),new File(['%PDF-1.7'],'synthetic.pdf',{type:'application/pdf'}));
 fireEvent.submit(screen.getByRole('button',{name:'Upload new version'}).closest('form')!);expect(await screen.findByText('Synthetic version uploaded.')).toHaveAttribute('role','status');expect(screen.getByLabelText('Friendly name')).toHaveValue('');await waitFor(()=>expect(refresh).toHaveBeenCalled());
});
it('offers real private preview/download and explicit cancellable deletion',async()=>{
 const user=userEvent.setup();render(<ResumeLibraryWorkspace documents={[doc]} available error={null}/>);
 expect(screen.getByRole('link',{name:'Download original'})).toHaveAttribute('href',`/api/resume-library/${doc.id}/file?download=1`);
 await user.click(screen.getByRole('button',{name:'PDF preview'}));expect(screen.getByTitle('PDF preview: Synthetic engineering')).toHaveAttribute('sandbox','');
 await user.click(screen.getByRole('button',{name:'Delete version'}));expect(screen.getByRole('alertdialog')).toHaveTextContent('Applications are retained');await user.click(screen.getByRole('button',{name:'Cancel'}));expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Delete version'})).toHaveFocus();expect(fetch).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Delete version'}));await user.keyboard('{Escape}');expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Delete version'})).toHaveFocus();
 await user.click(screen.getByRole('button',{name:'Delete version'}));await user.click(screen.getByRole('button',{name:'Confirm delete'}));await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Synthetic upload failure'));expect(screen.getByText('Synthetic engineering')).toBeInTheDocument();
});
