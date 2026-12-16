import { createHash, randomUUID } from 'node:crypto';

export const accounts = ['river@example.test', 'robin@example.test'];

// A valid, self-contained one-page PDF with a real cross-reference table.
export function resumePdf() {
  const stream = 'BT /F1 14 Tf 72 720 Td (Fictional sandbox - Systems support and SQL) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (const [i, body] of objects.entries()) {
    xref += `${String(pdf.length).padStart(10, '0')} 00000 n \n`;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  return Buffer.from(`${pdf}${xref}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

export function fixture(owner_id) {
  const id = randomUUID();
  const application_id = randomUUID();
  const bytes = resumePdf();
  const company = 'Lantern Vale Labs';
  const document = {
    id, owner_id, friendly_name: 'Systems support', version_label: 'Sandbox v1',
    original_filename: 'systems.pdf', mime_type: 'application/pdf', size_bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), object_path: `${owner_id}/${id}.pdf`,
    skill_tags: ['SQL', 'Linux'],
  };
  return {
    bytes,
    rows: {
      applications: [
        { id: application_id, owner_id, company, role: 'Systems analyst', stage: 'saved',
          requisition_id: 'LV-12', description: 'Required: SQL and Linux troubleshooting.' },
        { id: randomUUID(), owner_id, company, role: 'Support analyst', stage: 'applied', requisition_id: 'LV-14' },
      ],
      contacts: [{ owner_id, application_id, name: 'Finch Vale', company }],
      resume_documents: [document],
      application_resume_selections: [{ owner_id, application_id, resume_document_id: id }],
      application_events: [{ owner_id, application_id, kind: 'prepared', resume_document_id: id,
        resume_version_label: document.version_label }],
    },
  };
}
