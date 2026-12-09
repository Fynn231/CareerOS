import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CareerShell } from '@/components/CareerShell';
import { TodayQueue } from '@/app/workspace/today/TodayQueue';
import WorkspacePage from '@/app/workspace/page';
vi.mock('next/navigation',()=>({usePathname:()=>'/workspace/discover',useRouter:()=>({refresh:vi.fn()}),redirect:vi.fn()}));
vi.mock('@/lib/supabase/config',()=>({getSupabasePublicConfig:()=>({url:'test',anonKey:'test'})}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:async()=>({user:{id:'owner'},client:{},error:null})}));
vi.mock('@/lib/followups-query',()=>({loadWorkspaceApplications:async()=>({applications:[],totalCount:0,complete:true,followUpsAvailable:true})}));
vi.mock('@/app/workspace/WorkspaceApplications',()=>({WorkspaceApplications:()=>null}));
vi.mock('@/app/workspace/WorkspaceSnapshot',()=>({WorkspaceSnapshot:()=>null}));
vi.mock('@/app/workspace/SignOutForm',()=>({SignOutForm:()=>null}));
vi.mock('@/app/workspace/today/actions',()=>({updateTodayIntentAction:vi.fn()}));
it('makes real Discover a distinct active private navigation destination, leaving the demo accessible',()=>{
 render(<CareerShell><main>Discover</main></CareerShell>);
 const nav=screen.getByRole('navigation');
 expect(within(nav).getByRole('link',{name:'Discover jobs'})).toHaveAttribute('href','/workspace/discover');
 expect(within(nav).getByRole('link',{name:'Discover jobs'})).toHaveAttribute('aria-current','page');
 expect(screen.getByLabelText('Current data mode')).toHaveTextContent('Private account');
 expect(within(nav).getByRole('link',{name:'Quest Board'})).toHaveAttribute('href','/quest');
});
it('connects the saved-job empty state and workspace to real discovery',async()=>{
 const {unmount}=render(<TodayQueue applications={[]} available complete today="2026-10-22"/>);
 expect(screen.getAllByRole('link',{name:'Discover real jobs'}).every(link=>link.getAttribute('href')==='/workspace/discover')).toBe(true);
 unmount();render(await WorkspacePage());expect(screen.getByRole('link',{name:'Discover real jobs'})).toHaveAttribute('href','/workspace/discover');
});
