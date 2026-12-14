import type { TemplateId } from './design'

// Shared by the live page, PDF and Word. The drawing contains no résumé text.
function motif(id: TemplateId) {
  switch (id) {
    case 'modern':
      return `<g fill="none" stroke="currentColor" stroke-linecap="round">
        ${Array.from(
          { length: 14 },
          (_, i) =>
            `<path opacity="${0.18 + i * 0.028}" d="M${5 + i * 4} ${66 - i * 1.8} C100 ${-47 + i * 7} 125 ${151 - i * 3.5} 235 ${16 + i * 4.8}"/>`,
        ).join('')}
        <path opacity=".36" d="M68 82H221 M203 10H235"/>
        <circle cx="226" cy="82" r="2.6" fill="currentColor"/>
        <circle cx="197" cy="10" r="1.8" fill="currentColor"/>
      </g>`
    case 'executive':
      return `<g stroke="#e3c48c" fill="none">
        <path d="M8 73H232M26 79H214" opacity=".73"/>
        <path d="M54 73a66 66 0 0 1 132 0 M65 73a55 55 0 0 1 110 0" opacity=".82"/>
        ${Array.from(
          { length: 29 },
          (_, i) =>
            `<path transform="rotate(${(i - 14) * 6} 120 73)" d="M120 25V${i % 2 ? 41 : 47}" opacity=".72"/>`,
        ).join('')}
        <path d="M97 73a23 23 0 0 1 46 0 M103 73a17 17 0 0 1 34 0"/>
        <path fill="#e3c48c" d="M34 73l4-4 4 4-4 4z M198 73l4-4 4 4-4 4z M116 12l4-7 4 7-4 7z"/>
      </g>`
    case 'editorial':
      return `<circle cx="164" cy="46" r="39" fill="#f6e3d5"/>
        <circle cx="176" cy="47" r="40" fill="none" stroke="#d7a783" stroke-width=".8"/>
        <g stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none">
          <path d="M14 82C95 81 169 47 215 21 M64 76Q88 70 98 45 M107 66Q144 70 170 62 M149 53Q167 37 169 27"/>
          <path fill="#c9825f" d="M97 47Q89 34 111 19Q110 37 97 47 M79 73Q57 73 42 57Q68 58 79 73 M132 66Q158 69 169 84Q144 83 132 66 M168 30Q164 16 180 7Q180 20 168 30 M194 32Q218 8 233 13Q220 28 194 32"/>
          <path d="M105 66Q109 49 137 40Q121 64 105 66 M144 54Q131 38 150 19Q153 39 144 54 M168 63Q189 49 207 58Q193 66 168 63 M180 40Q207 28 225 40Q207 47 180 40 M67 76Q90 75 103 89Q81 89 67 76"/>
        </g>`
    case 'minimal':
      return `<g stroke="currentColor" fill="none">
        <path d="M83 28H235V78 M185 36H227V54" stroke-width="1.6"/>
        <path d="M143 45h10m-5-5v10 M165 45h10m-5-5v10"/>
        <path d="M66 28h10" stroke-width="4"/>
      </g>`
  }
}

export function ornamentUrl(id: TemplateId, color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="96" viewBox="0 0 240 96" color="${color}">${motif(id)}</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
