// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {
    IERC7984ERC20Wrapper
} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";

interface IMintable {
    function mint(address to, uint256 amount) external;
}

/// @notice Runs against the live BNB Smart Chain testnet deployment of the Zama Protocol and Zama's
/// cUSDCMock. Needs network access, so it only runs with BNB_TESTNET_FORK=true (`pnpm test:fork`).
contract BnbTestnetForkTest is TestFhevm {
    // Source: zama-ai/protocol-registry, tokenlist/bsc_testnet.tokenlist.json
    IERC7984ERC20Wrapper internal constant CUSDC =
        IERC7984ERC20Wrapper(0xbD875FBC6048461f703691793049Da082CeF9e78);

    bool internal forked;

    function setUp() public override {
        super.setUp();
        if (!vm.envOr("BNB_TESTNET_FORK", false)) return;

        FhevmChain memory chain = getFhevmChain("bnb_smart_chain_testnet");
        chain.rpcUrl = vm.envOr("BNB_TESTNET_RPC_URL", string("https://bsc-testnet.bnbchain.org"));
        fhevm.createSelectFork(chain);
        forked = true;
    }

    function test_shieldThenPayConfidentially() public {
        vm.skip(!forked);
        assertEq(block.chainid, 97);

        Account memory employer = makeAccount("confpay-fork-employer");
        Account memory employee = makeAccount("confpay-fork-employee");
        IERC20 usdc = IERC20(CUSDC.underlying());

        // The live total supply was encrypted before the fork, so its cleartext is unknown here.
        // Any value with room to mint works: nothing below reads it.
        forkUnknown(CUSDC.confidentialTotalSupply(), 1_000_000e6);

        vm.startPrank(employer.addr);
        IMintable(address(usdc)).mint(employer.addr, 1_000e6);
        usdc.approve(address(CUSDC), 1_000e6);
        CUSDC.wrap(employer.addr, 1_000e6);
        vm.stopPrank();

        (externalEuint64 input, bytes memory proof) =
            encryptUint64(400e6, address(CUSDC), employer.addr);
        vm.prank(employer.addr);
        CUSDC.confidentialTransfer(employee.addr, input, proof);

        assertEq(
            decrypt(CUSDC.confidentialBalanceOf(employee.addr), address(CUSDC), employee.key), 400e6
        );
    }
}
