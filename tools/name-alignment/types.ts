export type SymbolKind = "class" | "interface" | "method";

export interface ContractRef {
  kind: "implements" | "extends";
  name: string;
  filePath: string | null;
  memberNames: string[];
}

export interface CodeSymbol {
  id: string;
  kind: SymbolKind;
  ownerName: string | null;
  name: string;
  filePath: string;
  scope: string;
  signature: string;
  behavior: string;
  isStatic: boolean;
  hints: string[];
  contracts: ContractRef[];
  contractResolved: boolean;
  contentHash: string;
}
