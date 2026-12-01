using CustomerService from './customer-service';

// Columns of the customer list (open it with `cds watch` → Fiori preview of Customers).
// The demo changes this file: one change for release 1.0.0.0, one for 1.1.0.0
// (see docs/demo-script.md).
annotate CustomerService.Customers with @(
  UI.HeaderInfo: {
    TypeName      : 'Customer',
    TypeNamePlural: 'Customers',
    Title         : { Value: Name },
    Description   : { Value: ID }
  },
  UI.LineItem  : [
    { Value: ID,           Label: 'Customer' },
    { Value: Name,         Label: 'Name' },
    { Value: AccountGroup, Label: 'Account group' },
    { Value: CreatedOn,    Label: 'Created On' }
  ]
);
