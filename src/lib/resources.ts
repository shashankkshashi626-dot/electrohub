export const KINDS: Record<string, string> = {
  datasheet: "Datasheet", application_note: "Application note", guide: "Component guide",
  reference: "Project reference", tutorial: "Tutorial", manufacturer_doc: "Manufacturer documentation",
};
export const KIND_TABS: [string, string][] = [["", "Everything"], ["datasheet", "Datasheets"], ["application_note", "Application Notes"], ["guide", "Component Guides"], ["reference", "Project References"], ["tutorial", "Tutorials"], ["manufacturer_doc", "Manufacturer Documentation"]];
export const SECTIONS: [string, string][] = [["overview", "Overview"], ["electrical", "Electrical Characteristics"], ["mechanical", "Mechanical Characteristics"], ["connectivity", "Connectivity"], ["operating", "Operating Conditions"]];
