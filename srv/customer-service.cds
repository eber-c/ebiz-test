using { API_BUSINESS_PARTNER as S4 } from './external/API_BUSINESS_PARTNER';

// Lists the customers of the subscriber's S/4HANA system. Nothing is stored: every read is
// delegated to S/4 (see customer-service.js).
@path: '/customers'
service CustomerService {

  @readonly
  entity Customers as projection on S4.A_Customer {
    key Customer             as ID,
        CustomerName         as Name,
        CustomerFullName     as FullName,
        CustomerAccountGroup as AccountGroup,
        CreationDate         as CreatedOn,
  };
}
