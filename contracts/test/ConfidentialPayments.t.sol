// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";
import {ConfidentialTokenMock} from "./mocks/ConfidentialTokenMock.sol";

/// @notice The promises CONFPAY makes about who can open what, on a local chain where encryption is
/// simulated. They show the token's rules, not Zama's cryptography; `pnpm acceptance:testnet` tries
/// the same against the real network.
contract ConfidentialPaymentsTest is TestFhevm {
    ConfidentialTokenMock internal token;
    IACL internal acl;
    Account internal treasury;
    Account internal employee;
    Account internal colleague;

    function setUp() public override {
        super.setUp();
        token = new ConfidentialTokenMock();
        acl = IACL(ZamaConfig.getCoprocessorConfig().ACLAddress);
        treasury = makeAccount("treasury");
        employee = makeAccount("employee");
        colleague = makeAccount("colleague");
        token.mint(treasury.addr, 10_000e6);
    }

    function test_onlyPayerAndPayeeMayOpenAnAmount() public {
        bytes32 amount = _pay(employee, 2_500e6);

        assertTrue(acl.persistAllowed(amount, treasury.addr));
        assertTrue(acl.persistAllowed(amount, employee.addr));
        assertFalse(acl.persistAllowed(amount, colleague.addr));
        assertFalse(acl.persistAllowed(amount, address(this)));
    }

    function test_colleaguesCannotOpenEachOthersPay() public {
        bytes32 first = _pay(employee, 2_500e6);
        bytes32 second = _pay(colleague, 3_000e6);

        assertFalse(acl.persistAllowed(first, colleague.addr));
        assertFalse(acl.persistAllowed(second, employee.addr));
        assertFalse(acl.persistAllowed(_balance(colleague), employee.addr));
        assertFalse(acl.persistAllowed(_balance(treasury), employee.addr));
        assertFalse(acl.persistAllowed(_balance(employee), treasury.addr));
    }

    function test_paymentsAddUpOnBothSides() public {
        _pay(employee, 2_500e6);
        _pay(employee, 1);
        _pay(colleague, 3_000e6);

        assertEq(_open(employee), 2_500e6 + 1);
        assertEq(_open(colleague), 3_000e6);
        assertEq(_open(treasury), 4_500e6 - 1);
    }

    function test_encryptedInputBelongsToWhoMadeIt() public {
        (externalEuint64 input, bytes memory proof) =
            encryptUint64(100e6, address(token), treasury.addr);
        vm.prank(colleague.addr);
        vm.expectRevert();
        token.confidentialTransfer(employee.addr, input, proof);
    }

    function test_alteredProofIsRefused() public {
        (externalEuint64 input, bytes memory proof) =
            encryptUint64(100e6, address(token), treasury.addr);
        proof[proof.length - 1] = bytes1(uint8(proof[proof.length - 1]) ^ 1);
        proof[40] = bytes1(uint8(proof[40]) ^ 1);
        vm.prank(treasury.addr);
        vm.expectRevert();
        token.confidentialTransfer(employee.addr, input, proof);
    }

    function _pay(Account memory to, uint64 amount) private returns (bytes32) {
        (externalEuint64 input, bytes memory proof) =
            encryptUint64(amount, address(token), treasury.addr);
        vm.prank(treasury.addr);
        return euint64.unwrap(token.confidentialTransfer(to.addr, input, proof));
    }

    function _balance(Account memory holder) private view returns (bytes32) {
        return euint64.unwrap(token.confidentialBalanceOf(holder.addr));
    }

    function _open(Account memory holder) private returns (uint64) {
        return decrypt(token.confidentialBalanceOf(holder.addr), address(token), holder.key);
    }
}
