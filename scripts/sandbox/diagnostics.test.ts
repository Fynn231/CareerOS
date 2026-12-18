import { expect,it } from 'vitest';
import { sandboxFailure } from './diagnostics.mjs';

it.each([['SQLSTATE','Migration'],['no space left','disk'],['exec format error','image'],
  ['address already in use','Port'],['docker.sock','socket'],['unexpected','availability']])(
  'classifies %s without echoing CLI output', (signature, expected) => {
    const message=sandboxFailure('supabase','start',{stderr:'private detail '+signature,stdout:'sensitive setting'});
    expect(message).toContain(expected);
    expect(message).not.toMatch(/private detail|sensitive setting/);
  });
