module.exports = {
  type: 'mock_failure_test',
  async discoverUserData() { return []; },
  async deleteUserData() { throw new Error('Simulated connector failure'); },
  async verifyDeletion() { return { verified: false, reason: 'Mock failure' }; },
};
