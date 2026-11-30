const cds = require('@sap/cds');

// Every read goes to S/4HANA (mocked locally and in CI): the service stores nothing.
module.exports = class CustomerService extends cds.ApplicationService {
  async init() {
    const s4 = await cds.connect.to('API_BUSINESS_PARTNER');
    this.on('READ', 'Customers', (req) => s4.run(req.query));
    return super.init();
  }
};
