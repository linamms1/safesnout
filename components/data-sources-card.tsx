import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SOURCES = [
  {
    name: "BioVet veterinary clinic network",
    detail: "Core safety reference list (foods, plants, household items, human medicines). Licensed CC BY 4.0.",
    links: [
      { label: "bio.vet", href: "https://bio.vet" },
      { label: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" },
    ],
  },
  {
    name: "ASPCA Animal Poison Control",
    detail: "Toxic and non-toxic plants and people foods to avoid, cited on each matching result.",
    links: [{ label: "aspca.org", href: "https://www.aspca.org/pet-care/animal-poison-control" }],
  },
  {
    name: "Open Pet Food Facts",
    detail: "Pet food products and ingredient lists from barcode scans. Data under the Open Database License (ODbL).",
    links: [
      { label: "openpetfoodfacts.org", href: "https://world.openpetfoodfacts.org" },
      { label: "ODbL", href: "https://opendatacommons.org/licenses/odbl/1-0/" },
    ],
  },
  {
    name: "Pl@ntNet",
    detail: "Plant identification from photos. Identification only; verdicts come from the lists above.",
    links: [{ label: "plantnet.org", href: "https://plantnet.org" }],
  },
  {
    name: "openFDA and DailyMed",
    detail: "Optional, information-only match of scanned medication labels.",
    links: [
      { label: "open.fda.gov", href: "https://open.fda.gov" },
      { label: "DailyMed", href: "https://dailymed.nlm.nih.gov" },
    ],
  },
];

/** Attribution for every outside data source used by the safety checker. */
export function DataSourcesCard() {
  return (
    <Card id="data-sources">
      <CardHeader>
        <CardTitle className="text-lg">Data sources</CardTitle>
        <CardDescription>
          Safety verdicts come only from vetted reference lists. AI and Pl@ntNet only identify items; they never decide
          whether something is safe.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-3 text-sm">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <p className="font-medium">{s.name}</p>
              <p className="text-muted-foreground">{s.detail}</p>
              <p className="flex flex-wrap gap-3">
                {s.links.map((l) => (
                  <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    {l.label}
                  </a>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
