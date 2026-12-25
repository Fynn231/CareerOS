'use client';
import {useState} from 'react';
import {fictionalDirectory,suggestions,type DirectoryPerson,type Suggestions} from '@/lib/contact-directory';
import type {ContactRow} from '@/lib/contacts';
import s from './directory.module.css';

type Props = {company:string; contacts:ContactRow[]; busy:boolean; dirty:boolean; choose:(person:DirectoryPerson)=>void};

export function Directory({company,contacts,busy,dirty,choose}:Props) {
  const [pending,setPending]=useState(false);
  const [result,setResult]=useState<Suggestions>();
  async function look() {
    setPending(true);
    try {setResult(await suggestions(fictionalDirectory,company));}
    finally {setPending(false);}
  }
  return <aside className={s.box} aria-label="Fictional directory">
    <h3>Who works here?</h3>
    <p>Sandbox only. These fictional contacts stay local. Nobody receives a message.</p>
    {!company ? <p>Choose a linked application to see suggestions.</p> :
      <button type="button" onClick={look} disabled={busy||pending}>{pending?'Checking…':'Find contacts at '+company}</button>}
    {result?.error ? <p role="alert">{result.error}</p> : result && <>
      <p role="status">{result.source} · {result.people.length ? result.people.length+' found' : 'No matches'}</p>
      {dirty && <p>Clear the draft fields or finish saving before choosing another suggestion.</p>}
      {result.people.map(person=>{
        const saved=contacts.some(row=>(row.company===person.company && row.name===person.name) ||
          (person.email && person.email.toLowerCase()===row.email?.toLowerCase()));
        return <div key={person.name+'|'+person.email} className={s.card}>
          <strong>{person.name}</strong>
          <p>{person.role}</p>
          <p>{person.email??'No email on file'}</p>
          {saved ? <p>Already in Contacts</p> :
            <button type="button" disabled={busy||dirty} onClick={()=>choose(person)}>Review {person.name}</button>}
        </div>;
      })}
    </>}
  </aside>;
}
