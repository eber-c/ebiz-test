// The part of the S/4HANA Business Partner API (API_BUSINESS_PARTNER, OData V2) this demo reads.
// A real project imports the full EDMX with `cds import`; for the demo a hand-written subset is
// enough. Locally and in CI the service is mocked from data/API_BUSINESS_PARTNER-A_Customer.csv.
// In production it is reached through the subscriber's EBIZ_S4HANA destination (package.json).
@cds.external
service API_BUSINESS_PARTNER {

  entity A_Customer {
    key Customer             : String(10);
        CustomerName         : String(80);
        CustomerFullName     : String(220);
        CustomerAccountGroup : String(4);
        PostingIsBlocked     : Boolean;
        DeletionIndicator    : Boolean;
        CreationDate         : Date;
  }
}
