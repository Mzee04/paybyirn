export const flow = `flowchart LR
    S["Bisi · supplier"] -->|Invoice JSON| N["MOCK NRS MBS"]
    N -->|Signed clearance and IRN| R["Next.js relayer"]
    K["Lekki · scoped AP key"] -->|Signed payment order| R
    R -->|Register or settle| C["InvoiceSettlement · Aevum"]
    C -->|tUSD8 net| S
    C -->|tUSD8 VAT| V["On-chain VAT account"]
    V -->|Remit| M["MOCK collection wallet"]
    C -->|InvoicePaid event| B["Access-point bridge"]
    B -->|PARTIAL or PAID and tx hash| N`;

export const sequence = `sequenceDiagram
    actor S as Bisi
    participant N as MOCK NRS
    participant R as Relayer and bridge
    actor K as Lekki AP key
    participant C as InvoiceSettlement
    S->>N: Validate and sign the demo invoice
    N-->>S: IRN, encrypted MOCK QR and clearance
    S->>R: Submit cleared terms
    R->>C: registerInvoice
    C-->>R: InvoiceRegistered
    K->>R: Signed PayOrder
    R->>C: payWithOrder
    C-->>R: InvoicePaid, amount and status
    R->>N: Project PATCH write-back with transaction hash`;
