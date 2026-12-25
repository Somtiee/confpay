// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";
import {CoprocessorConfig} from "@fhevm/solidity/lib/Impl.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {ConfidentialTokenMock} from "./mocks/ConfidentialTokenMock.sol";

/// @notice Guards the dependency set. OpenZeppelin Confidential Contracts 0.5.3 declares a peer
/// dependency on version 0.11.1 of the FHEVM library, which cannot run on BNB Chain; CONFPAY overrides it with
/// 0.14.9. These tests fail if that combination stops working.
contract ToolchainCompatibilityTest is TestFhevm {
    ConfidentialTokenMock internal token;
    Account internal employer;
    Account internal employee;
    Account internal outsider;

    function setUp() public override {
        super.setUp();
        token = new ConfidentialTokenMock();
        employer = makeAccount("employer");
        employee = makeAccount("employee");
        outsider = makeAccount("outsider");
        token.mint(employer.addr, 10_000e6);
    }

    function test_bnbTestnetHasAZamaConfiguration() public {
        vm.chainId(97);
        CoprocessorConfig memory config = ZamaConfig.getCoprocessorConfig();
        assertEq(config.ACLAddress, 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36);
        assertEq(config.CoprocessorAddress, 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08);
        assertEq(config.KMSVerifierAddress, 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB);
    }

    function test_encryptedTransferIsReadableByBothParties() public {
        _pay(2_500e6);

        assertEq(_balanceAsHolder(employee), 2_500e6);
        assertEq(_balanceAsHolder(employer), 7_500e6);
    }

    function test_outsiderCannotDecryptAnEmployeeBalance() public {
        _pay(2_500e6);

        IACL acl = IACL(ZamaConfig.getCoprocessorConfig().ACLAddress);
        bytes32 balance = euint64.unwrap(token.confidentialBalanceOf(employee.addr));
        assertTrue(acl.persistAllowed(balance, employee.addr));
        assertFalse(acl.isAllowed(balance, outsider.addr));
        assertFalse(acl.isAllowed(balance, employer.addr));
    }

    /// @dev ERC-7984 moves zero instead of reverting, so payroll must never treat a successful
    /// transaction as proof that the requested amount was paid.
    function test_underfundedTransferSucceedsButMovesNothing() public {
        _pay(10_001e6);

        assertEq(_balanceAsHolder(employee), 0);
        assertEq(_balanceAsHolder(employer), 10_000e6);
    }

    function _pay(uint64 amount) private {
        (externalEuint64 input, bytes memory proof) =
            encryptUint64(amount, address(token), employer.addr);
        vm.prank(employer.addr);
        token.confidentialTransfer(employee.addr, input, proof);
    }

    function _balanceAsHolder(Account memory holder) private returns (uint64) {
        return decrypt(token.confidentialBalanceOf(holder.addr), address(token), holder.key);
    }
}
