import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { QuestDeck } from './QuestDeck';
import { encounters } from './fixtures';
it('browses bounded encounters and resets to a valid card when filtering', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  expect(screen.getByRole('button', {name: 'Previous job'})).toBeDisabled();
  for (let i = 0; i < 6; i++) await user.click(screen.getByRole('button', {name: 'Next job'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Platform Engineer');
  expect(screen.getByRole('button', {name: 'Next job'})).toBeDisabled();
  await user.click(screen.getByRole('button', {name: 'Main quests'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  expect(screen.getByRole('status')).toHaveTextContent('Encounter 1 / 3');
  await user.click(screen.getByRole('button', {name: 'Final bosses'}));
  expect(screen.getByRole('status')).toHaveTextContent('Encounter 1 / 2');
});
it('shortlists once, opens a saved encounter across filters, and removes it with a useful empty roster', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  await user.click(screen.getByRole('button', {name: 'Shortlist role'}));
  expect(screen.getByRole('button', {name: 'My shortlist (1)'})).toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'Final bosses'}));
  await user.click(screen.getByRole('button', {name: 'My shortlist (1)'}));
  await user.click(screen.getByRole('button', {name: 'View Junior Cloud Developer'}));
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  expect(screen.getByRole('status')).toHaveTextContent('Encounter 1 / 7');
  await user.click(screen.getByRole('button', {name: 'Remove from shortlist'}));
  await user.click(screen.getByRole('button', {name: 'My shortlist (0)'}));
  expect(screen.getByText('Choose “Shortlist role” on a job to compare it here.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'Browse encounters'}));
  expect(screen.getByTestId('quest-role')).toBeInTheDocument();
});
it('validates a session player name and uses the edited name', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  await user.click(screen.getByRole('button', {name: 'Edit player name'}));
  const input = screen.getByRole('textbox', {name: 'Player name'});
  await user.clear(input);
  await user.click(screen.getByRole('button', {name: 'Save name'}));
  expect(screen.getByRole('alert')).toHaveTextContent('Use 1–32 characters');
  await user.type(input, 'A'.repeat(33));
  await user.click(screen.getByRole('button', {name: 'Save name'}));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  await user.clear(input);
  await user.type(input, '  Nova  ');
  await user.click(screen.getByRole('button', {name: 'Save name'}));
  expect(screen.getByRole('heading', {name: 'Nova'})).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});
it('navigates with arrow keys except while editing or using a control', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  fireEvent.keyDown(screen.getByRole('main'), {key: 'ArrowRight'});
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
  await user.click(screen.getByRole('button', {name: 'Edit player name'}));
  await user.keyboard('{ArrowRight}{ArrowLeft}');
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
  fireEvent.keyDown(screen.getByRole('button', {name: 'Next job'}), {key: 'ArrowRight'});
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
});
function pointer(target: Element, type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, {pointerId: {value: 1}, isPrimary: {value: true}});
  fireEvent(target, event);
}
it('wires pointer swipes while ignoring taps, vertical intent, canceled gestures, and button drags', () => {
  render(<QuestDeck jobs={encounters} />);
  const card = () => screen.getByTestId('quest-card');
  pointer(card(), 'pointerdown', 200, 100);
  pointer(card(), 'pointerup', 190, 102);
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  pointer(card(), 'pointerdown', 200, 100);
  pointer(card(), 'pointermove', 195, 145);
  pointer(card(), 'pointerup', 100, 145);
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  pointer(card(), 'pointerdown', 200, 100);
  pointer(card(), 'pointercancel', 200, 100);
  pointer(card(), 'pointerup', 100, 100);
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  pointer(card(), 'pointerdown', 200, 100);
  pointer(card(), 'pointerup', 110, 110);
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
  const saveRole = screen.getByRole('button', {name: 'Shortlist role'});
  pointer(saveRole, 'pointerdown', 200, 100);
  pointer(saveRole, 'pointerup', 100, 100);
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Data Analyst');
});
it('switches dossier content between concrete preparation and the current mission', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  expect(screen.getByText(encounters[0].gaps[0])).toBeInTheDocument();
  expect(screen.queryByText(encounters[0].mission)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'Mission brief'}));
  expect(screen.getByText(encounters[0].mission)).toBeInTheDocument();
  expect(screen.queryByText(encounters[0].gaps[0])).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'Next job'}));
  expect(screen.getByText(encounters[1].mission)).toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'Fit dossier'}));
  expect(screen.getByText(encounters[1].gaps[0])).toBeInTheDocument();
});
it('keeps keyboard focus on the encounter across repeated card navigation', async () => {
  const user = userEvent.setup();
  render(<QuestDeck jobs={encounters} />);
  screen.getByTestId('quest-card').focus();
  await user.keyboard('{ArrowRight}{ArrowRight}');
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Security Analyst');
  expect(screen.getByTestId('quest-card')).toHaveFocus();
});

it('limits drag travel, snaps back on a short release and reverses the entry direction',async()=>{
  const user=userEvent.setup();
  render(<QuestDeck jobs={encounters}/>);
  const card=screen.getByTestId('quest-card');
  pointer(card,'pointerdown',100,100);
  pointer(card,'pointermove',200,103);
  expect(card.style.getPropertyValue('--drag')).toBe('14px');
  pointer(card,'pointerup',118,103);
  expect(card.style.getPropertyValue('--drag')).toBe('');
  expect(screen.getByTestId('quest-role')).toHaveTextContent('Junior Cloud Developer');
  await user.click(screen.getByRole('button',{name:'Next job'}));
  expect(card.querySelector('[data-entry=right]')).not.toBeNull();
  await user.click(screen.getByRole('button',{name:'Previous job'}));
  expect(card.querySelector('[data-entry=left]')).not.toBeNull();
});

it('compares only shortlisted roles, swaps an occupied slot and returns to the chosen job',async()=>{
  const user=userEvent.setup();
  render(<QuestDeck/>);
  const click=async(name:string)=>user.click(screen.getByRole('button',{name}));
  for (let i=0;i<3;i++) {
    if (i) await click('Next job');
    await click('Shortlist role');
  }
  await click('My shortlist (3)');
  await click('Compare two roles');
  const left=screen.getByRole('combobox',{name:'Role 1'});
  const right=screen.getByRole('combobox',{name:'Role 2'});
  expect(left).toHaveValue(encounters[0].id);
  expect(right).toHaveValue(encounters[1].id);
  await user.selectOptions(left,encounters[1].id);
  expect(right).toHaveValue(encounters[0].id);
  await user.selectOptions(right,encounters[2].id);
  expect(screen.getByText(encounters[2].mission)).toBeVisible();
  expect(screen.getByText(encounters[1].gaps[0])).toBeVisible();
  expect(screen.queryByText(encounters[0].mission)).toBeNull();
  expect(screen.queryByRole('option',{name:encounters[3].title})).toBeNull();
  await click('View Junior Security Analyst');
  expect(screen.getByTestId('quest-role')).toHaveTextContent(encounters[2].title);
  expect(screen.getByRole('button',{name:'My shortlist (3)'})).toBeVisible();
});

it('uses the matching portrait and never offers a two-role comparison with a single saved role',async()=>{
  const user=userEvent.setup();
  render(<QuestDeck/>);
  expect(screen.getByRole('img',{name:'Cloud Warden'})).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Next job'}));
  expect(screen.getByRole('img',{name:'Cipher Oracle'})).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Shortlist role'}));
  await user.click(screen.getByRole('button',{name:'My shortlist (1)'}));
  expect(screen.queryByRole('button',{name:'Compare two roles'})).toBeNull();
});

it('teaches a specific decision, supports another attempt and keeps answers separate from the shortlist',async()=>{
  const user=userEvent.setup();
  const {unmount}=render(<QuestDeck/>);
  const click=async(name:string|RegExp)=>user.click(screen.getByRole('button',{name}));
  expect(screen.queryByText(/party|recruit/i)).toBeNull();
  await click('Practice challenge');
  await click(/Finish the rollout/);
  expect(screen.getByText('Try another approach')).toBeVisible();
  expect(screen.getByText(/previous version gives you a baseline/)).toBeVisible();
  expect(screen.queryByText('Practice project')).toBeNull();
  await click(/Pause the rollout/);
  expect(screen.getByText(/Sketch a release checklist/)).toBeVisible();
  await click('Next job');
  expect(screen.queryByText('Good call')).toBeNull();
  await click(/Check which tickets/);
  expect(screen.getByText(/five-row example/)).toBeVisible();
  await click('My shortlist (0)');
  await click('Back to roles');
  await click('Previous job');
  await click('Practice challenge');
  expect(screen.getByRole('button',{name:/Pause the rollout/})).toHaveAttribute('aria-pressed','true');
  expect(screen.getByText(/Sketch a release checklist/)).toBeVisible();
  unmount();
  render(<QuestDeck/>);
  await click('Practice challenge');
  expect(screen.queryByText('Practice project')).toBeNull();
  expect(screen.getByRole('button',{name:/Pause the rollout/})).toHaveAttribute('aria-pressed','false');
});

it('offers an original practice decision for all seven roles without requiring a save',async()=>{
  const user=userEvent.setup();
  render(<QuestDeck/>);
  await user.click(screen.getByRole('button',{name:'Practice challenge'}));
  const questions = new Set<string>();
  for (let index=0;index<encounters.length;index++) {
    if(index) await user.click(screen.getByRole('button',{name:'Next job'}));
    const question=screen.getByRole('heading',{level:3,name:/\?$/});
    questions.add(question.textContent!);
    expect(screen.getByRole('group',{name:question.textContent!}).querySelectorAll('button[aria-pressed=false]')).toHaveLength(2);
  }
  expect(questions.size).toBe(7);
  expect(screen.getByRole('button',{name:'My shortlist (0)'})).toBeVisible();
});
