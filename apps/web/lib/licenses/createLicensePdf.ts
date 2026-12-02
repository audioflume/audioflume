import "server-only";
import sharp from "sharp";

type LicenseRecord = {
  id: string; song_id: string; song_title: string; artist_name: string;
  scope: string; plan_key: string; license_label: string; issued_at: string;
};

const logo = "<path d=\"M11.31,23.98c0-1.28.27-2.32.81-3.15.54-.82,1.27-1.47,2.19-1.93.92-.47,1.96-.8,3.11-1.01,1.15-.21,2.34-.34,3.57-.39l3.17-.11v-.74c0-1.5-.32-2.57-.96-3.22-.64-.65-1.67-.98-3.09-.98s-2.39.23-3.05.7c-.66.47-1.09,1.12-1.29,1.95l-3.5-.37c.34-1.79,1.18-3.1,2.52-3.94,1.34-.83,3.16-1.25,5.47-1.25,2.77,0,4.74.64,5.91,1.93,1.16,1.29,1.75,3.11,1.75,5.47v12.29h-3.68v-2.47c-.71.81-1.58,1.5-2.61,2.06-1.03.56-2.29.85-3.79.85-1.94,0-3.51-.48-4.71-1.44-1.2-.96-1.8-2.38-1.8-4.27ZM15.14,23.83c0,.88.27,1.59.81,2.12.54.53,1.41.79,2.61.79,1.67,0,3.02-.42,4.05-1.25,1.03-.83,1.55-2.05,1.55-3.64v-1.91l-2.94.11c-1.57.05-2.8.23-3.68.53-.88.31-1.5.73-1.86,1.27-.36.54-.53,1.2-.53,1.99Z\"/><path d=\"M19.91,39.23C9.18,39.23.44,30.5.44,19.76S9.18.3,19.91.3s19.47,8.73,19.47,19.47-8.73,19.47-19.47,19.47ZM19.91,3.5C10.94,3.5,3.64,10.79,3.64,19.76s7.3,16.27,16.27,16.27,16.27-7.3,16.27-16.27S28.88,3.5,19.91,3.5Z\"/><path d=\"M48.39,23.83c0-1.28.27-2.33.81-3.15.54-.82,1.27-1.47,2.19-1.93.92-.47,1.96-.8,3.11-1.01,1.15-.21,2.34-.34,3.57-.39l3.17-.11v-.74c0-1.5-.32-2.57-.96-3.22-.64-.65-1.67-.97-3.09-.97s-2.39.23-3.05.7c-.66.47-1.09,1.12-1.29,1.95l-3.5-.37c.34-1.79,1.18-3.1,2.52-3.94,1.34-.83,3.16-1.25,5.47-1.25,2.77,0,4.74.64,5.91,1.93,1.17,1.29,1.75,3.11,1.75,5.46v12.29h-3.68v-2.47c-.71.81-1.58,1.5-2.61,2.06-1.03.56-2.29.85-3.79.85-1.94,0-3.51-.48-4.71-1.44-1.2-.96-1.8-2.38-1.8-4.27ZM52.21,23.69c0,.88.27,1.59.81,2.12.54.53,1.41.79,2.61.79,1.67,0,3.02-.42,4.05-1.25,1.03-.83,1.55-2.05,1.55-3.64v-1.91l-2.94.11c-1.57.05-2.8.23-3.68.53s-1.5.73-1.86,1.27c-.36.54-.53,1.2-.53,1.99Z\"/><path d=\"M67.3,22.69v-12.7h3.86v12c0,1.6.27,2.73.81,3.4.54.68,1.4,1.01,2.58,1.01,1.35,0,2.54-.48,3.57-1.44.54-.49.95-1.01,1.23-1.56.28-.55.42-1.26.42-2.12v-11.3h3.86v19.1h-3.79v-2.83c-.91,1.18-1.89,2.04-2.94,2.59-1.06.55-2.2.83-3.42.83-2.13,0-3.7-.59-4.69-1.77s-1.49-2.92-1.49-5.23Z\"/><path d=\"M85.56,19.67c0-3.17.75-5.67,2.25-7.51,1.5-1.84,3.54-2.76,6.15-2.76,1.01,0,2.01.2,3,.61.99.41,1.91,1.14,2.74,2.19V2.82h3.86v26.28h-3.75v-2.61c-.79,1.03-1.67,1.82-2.67,2.37-.99.55-2.18.83-3.55.83-1.82,0-3.32-.44-4.51-1.31-1.19-.87-2.07-2.06-2.65-3.57-.58-1.51-.86-3.22-.86-5.13ZM89.53,19.56c0,1.74.24,3.12.72,4.12s1.09,1.72,1.84,2.15c.75.43,1.53.64,2.34.64,1.62,0,2.92-.54,3.9-1.62.98-1.08,1.47-2.64,1.47-4.67v-1.18c0-2.23-.47-3.86-1.42-4.9-.94-1.03-2.19-1.54-3.74-1.54-1.45,0-2.66.53-3.64,1.6-.98,1.07-1.47,2.87-1.47,5.39Z\"/><path d=\"M106.09,2.78h3.94v3.94h-3.94v-3.94ZM106.17,10h3.86v19.1h-3.86V10Z\"/><path d=\"M112.02,19.6c0-2.09.39-3.89,1.16-5.41s1.86-2.7,3.28-3.53c1.41-.83,3.07-1.25,4.99-1.25,2.92,0,5.2.9,6.85,2.7,1.64,1.8,2.47,4.25,2.47,7.34s-.84,5.66-2.52,7.49c-1.68,1.83-3.98,2.74-6.9,2.74s-5.23-.9-6.86-2.69c-1.63-1.79-2.45-4.26-2.45-7.4ZM116.03,19.53c0,2.09.42,3.77,1.25,5.06.83,1.29,2.2,1.93,4.09,1.93s3.26-.65,4.1-1.95c.85-1.3,1.27-2.99,1.27-5.08s-.42-3.7-1.27-4.99c-.85-1.29-2.21-1.93-4.1-1.93s-3.22.64-4.07,1.93c-.85,1.29-1.27,2.96-1.27,5.02Z\"/><path d=\"M133.92,13.2h-2.98v-3.05h2.98v-1.44c0-2.11.59-3.67,1.77-4.67,1.18-1.01,2.63-1.51,4.34-1.51.56,0,1.14.04,1.73.11.59.07,1.18.2,1.77.37l-.59,2.91c-.39-.12-.76-.2-1.1-.24-.34-.04-.69-.05-1.03-.05-.86,0-1.58.22-2.15.66-.58.44-.86,1.23-.86,2.36v1.51h4.71v3.05h-4.71v15.9h-3.86v-15.9ZM145.62,2.82h3.86v26.28h-3.86V2.82Z\"/><path d=\"M151.99,22.69v-12.7h3.86v12c0,1.6.27,2.73.81,3.4.54.68,1.4,1.01,2.58,1.01,1.35,0,2.54-.48,3.57-1.44.54-.49.95-1.01,1.23-1.56.28-.55.42-1.26.42-2.12v-11.3h3.86v19.1h-3.79v-2.83c-.91,1.18-1.89,2.04-2.94,2.59-1.06.55-2.2.83-3.42.83-2.13,0-3.7-.59-4.69-1.77s-1.49-2.92-1.49-5.23Z\"/><path d=\"M170.86,10h3.79v2.8c.83-1.13,1.75-1.97,2.76-2.54,1.01-.56,2.04-.85,3.09-.85,1.37,0,2.5.3,3.39.9.88.6,1.53,1.45,1.95,2.56,1.72-2.31,3.84-3.46,6.37-3.46,1.89,0,3.34.53,4.36,1.58,1.02,1.06,1.53,2.7,1.53,4.93v13.18h-3.83v-12.37c0-1.57-.26-2.64-.77-3.2-.52-.56-1.28-.85-2.28-.85-.54,0-1.09.09-1.66.28-.57.18-1.12.51-1.66.98-.44.39-.8.85-1.07,1.38-.27.53-.41,1.14-.41,1.82v11.96h-3.86v-12.37c0-1.5-.26-2.54-.79-3.15-.53-.6-1.28-.9-2.26-.9-1.15,0-2.23.48-3.24,1.43-.39.34-.75.79-1.09,1.34-.33.55-.5,1.29-.5,2.23v11.41h-3.83V10Z\"/><path d=\"M199.94,19.71c0-2.21.39-4.08,1.16-5.61.77-1.53,1.85-2.7,3.22-3.5,1.37-.8,2.96-1.2,4.75-1.2,1.96,0,3.58.4,4.84,1.2,1.26.8,2.2,1.9,2.82,3.31.61,1.41.92,3.04.92,4.88v1.69h-13.84c.1,1.96.58,3.49,1.45,4.58s2.14,1.64,3.81,1.64c1.45,0,2.52-.28,3.22-.83.7-.55,1.17-1.31,1.42-2.26h3.64c-.32,1.89-1.16,3.37-2.52,4.45-1.36,1.08-3.28,1.62-5.76,1.62-2.92,0-5.17-.88-6.75-2.65-1.58-1.77-2.37-4.21-2.37-7.32ZM204.54,15c-.37.83-.6,1.79-.7,2.87h10.01c-.1-1.82-.48-3.2-1.16-4.16s-1.9-1.44-3.66-1.44c-1.18,0-2.13.25-2.85.74-.72.49-1.27,1.15-1.64,1.99Z\"/>";
const escapeXml = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char] ?? char));

export async function createLicensePdf(license: LicenseRecord, holder: string) {
  const rows = [
    ["License holder", holder],
    ["Track", license.song_title],
    ["Artist", license.artist_name],
    ["License scope", license.scope],
    ["Coverage", license.license_label],
    ["Membership at issuance", license.plan_key.charAt(0).toUpperCase() + license.plan_key.slice(1)],
    ["Issued (UTC)", new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "UTC" }).format(new Date(license.issued_at))],
    ["License reference", license.id],
    ["Track ID", license.song_id],
  ];
  let y = 200;
  const details = rows.map(([label, value]) => {
    // Conservative line lengths keep long names and references inside the page.
    const lines = Array.from(value || "Not recorded").reduce<string[]>((acc, char) => {
      if (!acc.length || acc[acc.length - 1].length >= 51) acc.push("");
      acc[acc.length - 1] += char;
      return acc;
    }, []);
    const block = `<text x="52" y="${y}" font-size="10" fill="#707070">${label}</text>` +
      lines.map((line, index) => `<text x="220" y="${y + index * 15}" font-size="10">${escapeXml(line)}</text>`).join("") +
      `<path d="M52 ${y+14+(lines.length-1)*15}H560" stroke="#e5e5e5" stroke-width=".6"/>`;
    y += 36 + (lines.length - 1) * 15;
    return block;
  }).join("");
  const height = Math.max(792, y + 112);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="612" height="${height}" viewBox="0 0 612 ${height}">
    <rect width="612" height="${height}" fill="white"/>
    <g fill="#111111" font-family="sans-serif">
      <g transform="translate(52 45) scale(.48)">${logo}</g>
      <path d="M52 83H560" stroke="#dedede"/>
      <text x="52" y="126" font-size="23">Music license</text>
      <text x="52" y="147" font-size="10" fill="#666666">Record of license issuance</text>
      ${details}
      <path d="M52 ${y}H560" stroke="#dedede"/>
      <text x="52" y="${y+24}" font-size="9" fill="#666666">This record is subject to the applicable Audioflume license terms.</text>
      <text x="52" y="${y+41}" font-size="9" fill="#666666">Keep this reference for your records and licensing enquiries.</text>
      <text x="52" y="${height-25}" font-size="10" fill="#666666">Audioflume  |  Licensing records</text>
    </g></svg>`;
  const { data, info } = await sharp(Buffer.from(svg), { density: 216 }).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { deflateSync } = await import("node:zlib");
  const pixels = deflateSync(data);
  const stream = Buffer.from(`q 612 0 0 ${height} 0 0 cm /Im0 Do Q\n`);
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ${height}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${pixels.length} >>\nstream\n`), pixels, Buffer.from("\nendstream")]),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from("endstream")]),
  ];
  const chunks = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  let offset = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const chunk = Buffer.concat([Buffer.from(`${index+1} 0 obj\n`), object, Buffer.from("\nendobj\n")]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  chunks.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return Buffer.concat(chunks);
}
