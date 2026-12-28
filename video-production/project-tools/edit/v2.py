from ed import *
TH=Theme(False,(150,26,1620,911),994); SPEED=.96; TITLE="CONFPAY, the complete product tutorial"
CHN=["Introduction","Wallet connection\nand sign-in","Creating\nan organisation","Employees\nand contractors","Treasury\nand token setup","Payroll plans","Payroll Studio\nand CSV import","The AI copilot","Approval\nand authorisation","Confidential\npayment","Problems\nand recovery","The employee portal","Notifications\nand Gmail","Reports, audit\nand settings","Recap"]
C=lambda k,say:B(say,F("ch",x=dict(light=1,n=k,t=CHN[k-1])),lead=.55,tail=.55,min=3.1,ch=k)
L=lambda nm,q=None,**x:F(nm,q=q or [],x=dict(light=1,**x))
SH=dict(hash="0xb48574e100348eea91504cbcff129c5b4dce995d5142b1f6e321da0ad55c0f1c",block=151044146,to="0xbD875FBC6048461f703691793049Da082CeF9e78",time="2026-12-28T04:13:02.000Z",amount="16,000.00 USDCMock",**{"from":"0x33D26B3F6fEF7dAa295EfB63A3263b7B5B380eCA"})
PY=dict(hash="0xcbe9b71cd8212ae5c58b8ce7a8bebc1bf675cc65f2a06331c9e5144d17a9ecef",block=151045891,to="0x144f9d572B1B800029cF01DeA1C32D02870D5732",time="2026-12-28T04:26:10.000Z",amount="0xc284e6680c7328f2c902c15f4cf500c4dde41bf9a5ff00000000000000610500",**{"from":"0x33D26B3F6fEF7dAa295EfB63A3263b7B5B380eCA"})
MM=(1500,430,1.42)
BE=[
# ------------------------------------------------------------------ 1
B("Welcome to CONFPAY. This is the complete tutorial, from the first sign-in to an employee opening an encrypted salary.",L("i_open"),lead=1.6,tail=.6,ch=1),
B("Everything was filmed in the real app, on BNB testnet, with invented people and test money. Long waits are sped up, and say so.",S("c02","home","home+1.8"),S("c10a","top","top+3"),tail=.5),
B("First, the problem. A public blockchain shows every amount to everyone. For payroll, that hurts in five ways.",F("p_ledger",q=["For payroll"],x=dict(light=1)),tail=.5),
B(["One. A rival company looks up what you pay your engineers, and offers a little more.","With CONFPAY, the rival can see that a payment was made, but not how much it was."],L("case",["With CONFPAY"],n=1,k="rival",h="Rivals want your people"),tail=.6),
B(["Two. Employees find out what their colleagues earn. Some grow jealous, others grow complacent.","With CONFPAY, each person can open only their own pay."],L("case",["With CONFPAY"],n=2,k="team",h="Colleagues compare pay"),tail=.6),
B(["Three. Strangers follow your treasury, and know when money is short.","With CONFPAY, the balance is stored encrypted, and only the treasury wallet can open it."],L("case",["With CONFPAY"],n=3,k="treasury",h="Strangers watch your treasury"),tail=.6),
B(["Four. A contractor sees that someone else got more for the same work, and uses it against you.","With CONFPAY, each contract is settled on its own terms."],L("case",["With CONFPAY"],n=4,k="deal",h="Every contract becomes a benchmark"),tail=.6),
B(["Five. Criminals sort a public list by amount, and go for the highest earners.","With CONFPAY, there is no such list. Addresses and times do stay public, so this is confidentiality, not anonymity."],L("case",["With CONFPAY"],n=5,k="target",h="High earners become targets"),tail=.7),
B("Here is the exact line. Addresses, times and the token are public. Payment amounts and balances are encrypted. The payroll team also keeps its own records in CONFPAY, because someone has to prepare the payroll.",L("t_table",step=.5),tail=.8),
B("There are two sides. Employers prepare, approve and pay. Employees and contractors see their own pay, and nothing else.",S("c14b","light-1.5","light+1.5"),S("c12a","hello","hello+2.5"),tail=.5),
# ------------------------------------------------------------------ 2
C(2,"Chapter two. Signing in with a wallet."),
B("Open the website, and choose Connect wallet. You do not need an email address, a password, or any money.",S("c02","home","home+1.8"),S("c02","connect-.3","signin+2"),tail=.4),
B("Pick your wallet. Here it is MetaMask, and it asks which account to share. CONFPAY never asks for a recovery phrase or a private key. Nobody honest does.",S("c02","signin+1.5","mm-.6",z=("MetaMask",1.35),zt=.3),S("c02","mm","wrongnet-1.6",w=1.6,z=MM,zt=.3),tail=.45),
B("If the wallet is on another network, CONFPAY notices, and offers to switch. We want BNB Smart Chain testnet, where the money is only test money.",S("c02","wrongnet","wrongnet+1.6",at=1,c=[("Your wallet is on another network","It checks the network for you",.8)]),S("c02","mmnet-1.2","mmnet+.25",z=MM,zt=.2),S("c02","rightnet-1","rightnet+1.4"),tail=.4),
B("Now choose Sign in. The wallet shows a readable message. Signing it proves the wallet is yours. It is not a transaction, and it costs nothing.",S("c02","mmsign-3.2","mmsign-.4",w=.8),S("c02","mmsign-1.2","mmsign+.25",w=1.7,z=(1500,430,1.55),zt=.3),S("c02","in-.8","in+1.4",w=.8),tail=.5),
B("Two people can share a computer, each with a wallet. Amara signs out from the menu.",S("c02s","menu-1","menu+2"),S("c02s","beforeout","out+.8"),tail=.35),
B("Another account is picked in the wallet, and signs its own message. Now it is Kenji. Switching the wallet alone never switches the person. A new signature does.",S("c02s","mmpicked-1.2","mmpicked+.25",z=MM,zt=.2),S("c02s","kenji","kenji+2"),S("c02s","mm-1.2","mm+.25",z=MM,zt=.2),S("c02s","in","in+2.5"),tail=.6),
# ------------------------------------------------------------------ 3
C(3,"Chapter three. Creating an organisation."),
B("A new wallet belongs to nobody yet. Ada creates an organisation called Baobab Studio.",S("c03a","start+1","start+4",w=.8),S("c03a","form","filled+1",w=1.4),tail=.4),
B("Next come the country, the pay cycle and the time zone, because a payday is a local date.",S("c03a","profile","profile+4"),S("c03a","prefs","prefs+4"),tail=.4),
B("The payment asset is cUSDCMock. It is a confidential test token published by Zama. It has no value.",S("c03a","asset","asset+5",c=[("cUSDCMock","A test token, with no value",1)]),tail=.5),
B("Ada invites Femi as payroll manager, by wallet address. Only that exact wallet can accept.",S("c03a","team+1","pm+1.5"),S("c03a","invited-.5","invited+3"),tail=.4),
B("Then Femi opens the link, and signs in with the invited wallet.",S("c03e","join+.5","join+3.5"),S("c03e","in-.6","in+1.6"),tail=.5),
B("Now the treasury. This is the wallet that pays, and it is never assumed to be the wallet you sign in with.",S("c03b","wallet","wallet+4"),S("c03b","mmpicked-1.2","mmpicked+.25",z=MM,zt=.2),S("c03b","treasuryacc-1.5","treasuryacc+1.5"),tail=.35),
B("It proves itself with its own signature. CONFPAY stores the address, never the key.",S("c03b","mmsign-1.2","mmsign+.25",z=MM,zt=.2),S("c03b","verified","verified+3"),tail=.5),
B("The dashboard is ready. Under Organisation settings are the roles: owner, administrator, payroll manager.",S("c03b","dash-1","dash+2"),S("c03d","org","org+2.4"),S("c03d","team","team+3"),tail=.4),
B("Payment control decides how many approvals a payment needs, and whether people may approve what they prepared. Baobab Studio says no: someone else always has to look.",S("c03d","control","control+2.5",w=.8),S("c03d","policy-1","saved+.5",w=1.4),tail=.4),
B("Last, the owner appoints who may authorise payments. Even an owner is not appointed automatically.",S("c03d","signer-.5","appointed+1.4"),tail=.7),
# ------------------------------------------------------------------ 4
C(4,"Chapter four. Employees and contractors."),
B("On the workforce page, choose Invite someone to pay. Amara is an employee.",S("c04a","empty","empty+3.6",w=.8),S("c04a","form-.3","pay-3"),tail=.35),
B("Add the role, the department, and the agreed pay. The wallet address decides who can accept.",S("c04a","pay-.8","filled+1.5"),S("c04a","ready-.6","ready+1.5",w=.6),tail=.5),
B("For several people at once, import a list from a CSV file.",S("c04b","wf+1.5","choose+1"),tail=.3),
B("CONFPAY checks each row before it saves anything. Here one wallet address is not valid, and one person is in the file twice.",S("c04b","check+1","check+4",w=.7),S("c04b","problems-3.5","problems+2",w=1.3),tail=.4),
B("Correct or remove them, and only then are the invitations created.",S("c04b","clean-.3","clean+2"),S("c04b","done-.6","done+1.6"),S("c04b","list","list+2.4"),tail=.5),
B("Now Amara's side. The link opens, but the invitation can only be accepted with the invited wallet.",S("c04c",1,2.1),S("c04c",34.6,36.3,z=MM,zt=.2),S("c04c","join-.5","join+2"),tail=.4),
B("A few personal details follow. Then Amara sees exactly which wallet will be paid. That is the payment destination, and it was proven with a signature.",S("c04c","profile+1","s2-1",w=.9),S("c04c",80,84,w=1.4,z=("You are paid here",1.4),c=[("You are paid here","Proven with a signature",1)]),tail=.4),
B("And the employee portal opens.",S("c04c","portal-1.2","portal+1.6"),tail=.5),
B("Kenji, a contractor, joined the same way. The list shows who can be paid, and each profile keeps the role, the agreed pay and the verified wallet.",S("c04d","list","list+4"),S("c04d","person","person+4.5"),tail=.4),
B("Pay can be changed at any time. It counts for the next payroll, and never rewrites one that was already approved.",S("c04d","edit","edit+2.5",w=.7),S("c04d","pay","saved+1.5",w=1.3),tail=.35),
B("Someone leaves? Suspend the person, or end the employment. The payment history stays.",S("c04d","manage-1.2","manage+1.8"),tail=.7),
# ------------------------------------------------------------------ 5
C(5,"Chapter five. The treasury and the test token."),
B("Confidential Payments shows the treasury wallet, with two balances. One is public, one is confidential.",S("c05a","treasury","treasury+4"),tail=.4),
B("First, free test tokens. One click, one transaction, and public test USDC arrives.",S("c05a","treasury+4","mmget-1.4",w=.8),S("c05a","mmget-1.2","mmget+.25",w=.8),S("c05a","got-1","got+2"),tail=.4),
B("Now we shield them. Shielding swaps public tokens for the confidential kind, one for one.",S("c05a","dialog","dialog+5.5"),tail=.35),
B("It takes two confirmations: one allows the token contract to take the amount, one makes the deposit.",S("c05a","mmallow-1.2","mmallow+.25"),S("c05a","mmdeposit-1.2","mmdeposit+.25"),S("c05a","depositwait","shielded+1.5",w=1.2),tail=.5),
B(["Be aware: the deposit itself is public. This is the record of our own sixteen thousand.","It has to be, because the tokens leave a public balance. What happens afterwards is encrypted."],L("c_record",["This is the record"],rec=SH,plain=1,A=0,d="@sixteen thousand",title="Public record of a deposit",note="A deposit leaves a public balance, so its amount can be read."),tail=.7),
B("On the page, the confidential balance is a seal. To open it, the treasury wallet signs a permission, and Zama's network returns the number to this browser only.",S("c05a","sealed-.5","sealed+3"),S("c05a","mmdecrypt-1.2","mmdecrypt+.25",z=MM,zt=.1),S("c05a","decrypting+1","decrypting+3",w=.6),S("c05a","open-.8","open+1.4"),tail=.4),
B("If that ever fails, the app says so. It never invents a balance.",S("c05a","open+.4","open+1.5"),tail=.6),
# ------------------------------------------------------------------ 6
C(6,"Chapter six. Payroll plans."),
B("The pay calendar holds the time zone, and the days nobody works. Here the first of January is off.",S("c06a","cal","cal+3"),S("c06a","tz","off+1.5"),tail=.4),
B("A new schedule can be weekly, every two weeks, twice a month, monthly, or on your own dates. The next paydays appear as you choose.",S("c06b","form","weekly+2",w=.8),S("c06b","biweekly-.6","biweekly+2.2",w=.8),S("c06b","twice-.6","twice+2.6"),S("c06b","custom-.6","custom+2",w=.8),S("c06b","monthly-.4","monthly+3"),tail=.4),
B("When a payday falls on a day off, it moves to the working day before. The cut-off says how early the payroll is prepared, so there is time to check it.",S("c06c","nonwork-.5","nonwork+3.5"),S("c06c","cutoff-.5","cutoff+3.5"),tail=.4),
B("Choose who is in it, and use the agreed pay.",S("c06c","people-.5","agreed+1.6"),tail=.35),
B("Then read the promise at the bottom. The schedule prepares. It approves nothing, and pays nobody.",S("c06c","promise-1.5","promise+3.5",z=(900,650,1.3)),tail=.4),
B("Start it, pause it, and resume it whenever you like.",S("c06c","started-.6","started+1.4"),S("c06c","paused-.6","paused+1.4"),S("c06c","resumed-1.4","resumed"),tail=.35),
B("Moments later the first payroll was there. The scheduler prepared it, with nobody on the page. Now it waits for a person.",S("c06c","auto-.6","auto+1.8"),S("c09a","run-.4","run+1.6",w=.8),tail=.5),
B("A second schedule pays contractors twice a month. CONFPAY even noticed that these three were already in another run for the same day, and warned us before anyone was paid twice.",S("c06d","dates-1","agreed+.5",w=.8),S("c06d","dupewarn-2.6","dupewarn+3",w=1.2),tail=.7),
# ------------------------------------------------------------------ 7
C(7,"Chapter seven. Payroll Studio and CSV import."),
B("Not everything repeats. Here Femi starts a one-time run, a launch bonus, and picks the people.",S("c07a","new-.6","draft-1",w=.9),S("c07a","draft","choose+1.5",w=1.1),tail=.4),
B("The amounts come from a file. CONFPAY reads the columns, and we say what each one holds: the name, the wallet, the bonus, and the reason.",S("c07a","import-.5","read+2",w=.8),S("c07a","read+5","mapped+.8",w=1.3),tail=.4),
B("Three rows need attention, and the messages are plain. Kenji is in the file twice.",S("c07a","errors","errors+2.6",c=[("Kenji Mori is in row 2 already","A duplicate",.9)]),tail=.3),
B("One person is not in this organisation. And one amount is the words two hundred, not a number.",S("c07a","errors+2.8","errors+4",at=.4,c=[("Nobody, or more than one person, matches this","An unknown person",.3)]),S("c07a","errors+4","errors+5.3",at=.4,c=[("Has a bonus that cannot be paid","Not a number",.3)]),tail=.35),
B("While one row has a problem, nothing is used. We load the corrected file, and all three rows are fine.",S("c07a","fixedfile+.3","fixedfile+2",w=.7),S("c07a","clean-2","clean+1.6",w=1.3),tail=.4),
B("The run shows each amount with its reason, and the total. Review shows it all once more. It is still only a draft.",S("c07a","used","used+2.4"),S("c07a","review2","review2+2"),tail=.4),
B("A run from a schedule is checked against the one before. New people, changed amounts and missing wallets are marked, and a surprising amount needs a written reason.",S("c09a","rows","rows+4"),S("c09a","needsreason-.4","needsreason+2.6"),S("c09a","bonus-.4","bonus+1.8"),tail=.7),
# ------------------------------------------------------------------ 8
C(8,"Chapter eight. The AI copilot."),
B("The copilot is off until an owner turns it on. First it lists what the AI is sent, and what is never sent: names, wallets, and amounts from your records.",S("c08a","off","off+3",w=.7),S("c08a","consent","consent+6",w=1.4),S("c08a","on-.4","on+1.2",w=.5),tail=.45),
B("Femi types an everyday request: prepare the upcoming contractor payroll, compare it with the previous cycle, and identify unusual changes.",S("c08b","page+1.6","asked",z=(900,980,1.45),zt=.5),tail=.4),
B("The copilot reads the pay dates, compares two cycles, and looks for recent changes. Each step uses only records Femi is allowed to see.",S("c08b","answer+4","answer2+1.5",w=1),S("c08b","answer2+1.5","answer2+6",w=1,z=(900,430,1.35)),tail=.4),
B("It found one thing worth a look. Lena would get fifty percent more than last time. That is right, because the agreed pay was raised after the last cycle. A person decides.",S("c08b","draft","look-.8",w=.8),S("c08b","look+.3","look+2.4",w=1.2,z=("Gets 50% more than last time",1.45),c=[(["Lena Fischer^-1","Gets 50% more than last time"],"1,200 before, 1,800 now",.9)]),tail=.4),
B("Save as draft creates a run for people to check. So what happens if we ask for more? Now approve it, sign it and pay everyone.",S("c08b","saved-.8","saved+1.4",w=.8),S("c08b","asked2-2.2","asked2+.3",z=(900,980,1.45),zt=.3),tail=.4),
B("It refuses. The copilot has no way to approve, to sign, to move money, to change a role, or to open an encrypted balance. Those tools were never given to it.",S("c08b","refusal","refusal+2.4",w=1),S("c08b","refusal","refusal+2.4",w=1.2,z=("Approve a payroll",1.5),c=[(["Approve a payroll","Open encrypted balances"],"Not possible for the AI",.9)]),tail=.4),
B("When the free AI service is busy, the copilot waits, and says so. And if it is unavailable, everything else in CONFPAY still works.",S("c08b","answer2+.5","answer2+2.5",z=(700,500,1.5),zt=.3),tail=.7),
# ------------------------------------------------------------------ 9
C(9,"Chapter nine. Approval and authorisation."),
B("Femi sends the monthly payroll for approval. Femi prepared it, so there is no Approve button here.",S("c09a","review","sent-2",w=1),S("c09a","sent","sent+3",w=1),tail=.4),
B("Ada gets a notification, and opens the run. One bonus does not look right, so Ada rejects it. The run goes back to Femi.",S("c09b","dash","notifs+1.6",w=.8),S("c09b","bonusrow-1","bonusrow+2.2",w=1,z=(1050,400,1.35)),S("c09b",27.2,28.8,w=.9,z=(1500,720,1.6)),S("c09b","reject+.9","reject+3",w=.8),tail=.4),
B("Femi sees the rejection, corrects the amount, and sends it again. Each step stays in the history, with a name and a time.",S("c09c","back","back+3.4",z=(900,560,1.45)),S("c09c","resent-1","resent+1",w=.8),S("c09b","history-.4","history+1.8",z=("Rejected",1.6),c=[("Rejected","Who, and when",.5)]),tail=.4),
B("This time Ada approves. But approval is not payment. The run now waits for a signature.",S("c09d","run+3","approved-.2",z=(1500,560,1.6)),S("c09d","approved-.2","approved+3",z0=(1500,560,1.6),z=(1500,560,1.62)),tail=.4),
B("Only an appointed person can authorise, and only with the wallet used to sign in. If the wallet is on another account, CONFPAY asks for the right one.",S("c09d","approved+4","approved+11",z0=(1500,560,1.6),z=(1500,560,1.75),c=[("Your wallet is on","It names the wallet it needs",3.4)]),tail=.35),
B("The wallet shows what is being authorised: the run, the number of people, and a fingerprint of the exact amounts. Change one of them later, and this signature no longer counts.",S("c09e","sign","mm-2",w=.7),S("c09e","mm-1.2","mm+.25",w=1.5,z=(1500,430,1.55),zt=.3),S("c09e","signed-.6","signed+1.2",w=.7),tail=.7),
# ------------------------------------------------------------------ 10
C(10,"Chapter ten. The confidential payment."),
B("Now the treasury wallet is connected. The Payment Command Centre shows five people, and nothing sent yet.",S("c10a","centre","centre+3.6"),tail=.35),
B("Before the first payment it checks everything again: who you are, the approval, the treasury, each recipient wallet, the balance and the network.",S("c10a","checks","checks+5.5"),tail=.4),
B("Read the summary carefully. Five people, fifteen thousand, five separate transactions. A payment cannot be taken back.",S("c10a","dialog","dialog+4"),S("c10a","facts-1","facts+2.4"),tail=.4),
B("To check the balance, the treasury opens it once more, with a signature.",S("c10a","mm1-1.2","mm1+.25",z=MM,zt=.1),tail=.35),
B("Then the amount for Amara is encrypted inside this browser. Only the encrypted form is handed to the wallet, and to the network.",S("c10a","encrypting","encrypting+2.4",w=.8),S("c10a","sent1+2","mm2-2.4",w=1.2),tail=.4),
B("The wallet shows the transaction: BNB testnet, the token contract, a tiny network fee. No amount, because it cannot read it either.",S("c10a","mm2-1.2","mm2+.25",z=MM,zt=.1,maxsp=1),tail=.4),
B("The network records it, and CONFPAY compares the chain with the approved payment. Only then does it say Paid. The same happens for each of the five.",S("c10a","sent2+1","mm3-1",w=1),S("c10a","sent3+1","sent6",w=1.4),tail=.4),
B("Five of five. Every payment was matched with the blockchain, and each one has its own transaction to look up.",S("c10a","done-1","finished+1.5"),S("c10a","top","top+3"),S("c10a","details","details+4"),tail=.5),
B(["What does the public see? This is the record of the payment to Amara, read from a BNB testnet node.","The sender, the recipient and the time are readable by anyone.","The amount is not. In its place is a handle, a pointer to encrypted data that Zama's network guards."],L("c_record",["The sender,"],rec=PY,A=0,d="@The amount is not",title="Public record of the payment to Amara"),tail=.7),
B("Two wallets can open that amount: the treasury that paid, and the person who was paid. Colleagues, rivals and CONFPAY itself cannot read it from the chain.",S("c10a","everyone#0","everyone#0+4",at=2.5),S("c10a","everyone","everyone+2"),tail=.7),
# ------------------------------------------------------------------ 11
C(11,"Chapter eleven. When something goes wrong."),
B("Things go wrong in real life, so we made them go wrong on purpose. First, too little money.",S("c11b","ready","ready+2.4"),tail=.3),
B("The treasury is short by two thousand, nine hundred and twenty-five, and the page says so.",S("c11b","short-.8","short+1.6",at="short+.9",z=(840,700,1.4),c=[("2,925.00 short","Found before anything is sent",.9)]),tail=.35),
B("If you press on anyway, CONFPAY refuses before the wallet even opens. Nothing was sent. So we shield more tokens.",S("c11b","dialog","refused+1"),S("c11b","message","message+4"),tail=.4),
B("Second, a refusal in the wallet. Kenji is paid. Then, for Lena, we press Cancel.",S("c11c","ok1+15","mmreject-3",w=1),S("c11c","mmreject-1.2","mmreject+.25",w=1,z=MM,zt=.1),tail=.35),
B("The run stops. One of three is paid, one was declined, one is waiting. Nobody who was paid is asked again.",S("c11c","rejected","rejected+4.5",at="rejected+3",c=[("Some people have been paid","No double payment",3.4,16,"b")]),tail=.4),
B("Third, the wrong network. The Pay button disappears, and a Switch button takes its place.",S("c11c","wrongnet","wrongnet+4",at="wrongnet+.8",c=[("Your wallet is on another network","Payment is blocked",1)]),S("c11c","back-.6","back+1.4",w=.6),tail=.4),
B("Now a safe retry. The list holds only the two who are still unpaid. Two confirmations later, the run is complete.",S("c11c","retry","retry+3"),S("c11c","rok1","rmm2-1",w=.9),S("c11c","alldone","alldone+3"),tail=.4),
B("And if a transaction is slow, you can close the page. CONFPAY keeps watching it, and will not send it a second time.",S("c11c","rok1+4","rok1+9"),tail=.35),
B("A run that should not go ahead can be cancelled before it is paid. It asks for a reason, and stays on record.",S("c11a","cancel-1","cancel+6"),S("c11a","cancelled","cancelled+2.5",w=.7),tail=.7),
# ------------------------------------------------------------------ 12
C(12,"Chapter twelve. The employee portal."),
B("Amara signs in with the wallet that was invited. No email, no password.",S("c12a",4.9,6.6,w=.8),S("c12a","hello-.6","hello+2.4"),tail=.35),
B("The next payday is at the top. The balance is sealed until Amara asks for it, and signs.",S("c12a","opening-.6","opening+1"),S("c12a","mm-1.2","mm+.25",z=MM,zt=.1),S("c12a","decrypting","open+.4"),tail=.35),
B("Four thousand, two hundred and fifty. It was decrypted for this wallet, on this screen, straight from the blockchain.",S("c12a","open","what-1",z=(1500,560,1.5),zt=.4),tail=.4),
B("The portal also explains who sees this pay. The payroll team does. Colleagues do not.",S("c12a","who","who+5"),tail=.4),
B("Payments lists everything received. Inside one payment, two figures are kept apart: what the blockchain says, and what the employer wrote down.",S("c12a","payments","payments+2.2",w=.7),S("c12a","payment","amount",w=.7),S("c12a","amount","record+2",w=1.2),tail=.4),
B("Below is the receipt, which can be downloaded with or without the amount, and a plain list of what others can see.",S("c12a","receipt","receipt+3"),S("c12a","others","others+4"),tail=.4),
B("There is a payslip for each payment, a calendar of upcoming paydays, and the wallet that gets paid.",S("c12a","payslip","payslip+3"),S("c12a","upcoming","upcoming+2"),S("c12a","wallet+.5","wallet+3.2"),tail=.35),
B("Notifications tell Amara what changed, and the profile can be edited here.",S("c12a","notifs-.2","notifs+1.1"),S("c12a","account+.6","account+4"),tail=.4),
B("Now the important test. Signed in as Amara, we open the exact address of Kenji's payment. Page not found. The app does not even admit that it exists.",S("c12b","go_kenjis","kenjis-.4",w=.6),S("c12b","kenjis","kenjis+1.6"),tail=.4),
B("And the employer area? Amara is sent straight back to the employee portal. The server decides this, not a hidden button.",S("c12b","go_employer+.4","employer+1.7"),tail=.7),
# ------------------------------------------------------------------ 13
C(13,"Chapter thirteen. Notifications and Gmail."),
B("Notifications inside CONFPAY work for everyone, with nothing to set up. They leave out amounts, because screens get seen.",S("c09b","notifs","notifs+5"),S("c12a","notifs","notifs+3"),tail=.4),
B("Email is optional. An organisation may connect a Gmail account, to send invitations and payday reminders.",S("c13a","comm","comm+2"),tail=.35),
B("Baobab Studio has not connected one, and that is what you see: not connected, and nothing is sent by email.",S("c13a","comm+.4","comm+2",at="comm+1.8",c=[("No Gmail account connected","The real state of this organisation",.8)]),tail=.4),
B("If it is connected, CONFPAY asks Google only for permission to send. It cannot read an inbox. Emails never contain an amount, and nobody signs in, approves or pays by email.",S("c13a","comm2","comm2+2.4"),S("c13a","comm3-.6","comm3+1.4"),tail=.4),
B("Google has not yet reviewed the app for public use, so for now only invited test accounts can connect.",S("c13a","comm+1","comm+2"),tail=.7),
# ------------------------------------------------------------------ 14
C(14,"Chapter fourteen. Reports, audit and settings."),
B("Transactions shows each payment, and where it stands. Open one to follow it from preparation to confirmation.",S("c14a","tx","tx+2.4"),S("c14a","txdetail","txdetail+1.2"),tail=.4),
B("Reports add up what payroll has cost, by month, by department, for employees and for contractors. Only payments confirmed on the chain are counted.",S("c14a","reports","reports+2.6"),S("c14a","reports2","reports2+1.8"),tail=.4),
B("Activity is the audit trail. Who prepared, who approved, who paid, and when. Entries cannot be edited or deleted in CONFPAY.",S("c14b","activity","activity+5"),tail=.4),
B("Roles are enforced. Femi can read the payment rules, but not change them, and does not see the activity log.",S("c14r","control","control+3",at=1.5,c=[("Only owners and administrators can change these settings","Signed in as payroll manager",.8)]),S("c14r","team","team+1.8",w=.8),tail=.4),
B("Your account holds your profile, your sign-in wallets, and your notification choices.",S("c14b","account","account+3.4"),tail=.35),
B("And the whole app has a light and a dark theme.",S("c14b","light","dark+2"),tail=.7),
# ------------------------------------------------------------------ 15
C(15,"Chapter fifteen. Recap."),
B("That is the whole journey. Sign in with a wallet. Invite your people. Shield test tokens. Prepare, approve, authorise, and pay. And each person opens only their own salary.",L("recap",step=.95),tail=.6),
B(["Go back to the five situations. The rival, the colleague, the stranger, the contractor and the criminal all look at the same public chain.","They see that a payment happened. They do not see what it was worth."],F("p_answers",q=["the colleague","the stranger"],x=dict(light=1)),tail=.6),
B("Know the limits too. CONFPAY runs on a test network. It has been tested by its makers, but no independent audit has been done. Addresses, times, and money moving in or out of the public token stay visible.",L("t_table",step=.3,title="Know the limits"),tail=.7),
B(["CONFPAY. Confidential payroll. Intelligent payouts.","Try it at confpay dot vercel dot app."],L("c_close",["Try it"],c1="@Confidential",c2="@Intelligent",line="Try it yourself on BNB testnet"),lead=.6,gap=.8,tail=4.2,sub=["CONFPAY. Confidential payroll. Intelligent payouts.","Try it at confpay.vercel.app."]),
]
_c={}
def extra(fr,F_,M,b,sh,th):
    if sh.film: return fr
    k=max(x.ch for x in BE if x.ch and x.f0<=F_)
    if k not in _c: _c[k]=label(f"{k}  {CHN[k-1]}".replace("\n"," "),20,(255,255,255),(70,78,94),w=600,px=15,py=9,r=11)
    im,pd,w,h=_c[k]; blit(fr,im,150-pd,1064-h-pd,.97); W0=1620; y=1072; cv2.rectangle(fr,(150,y),(150+W0,y+2),(228,220,214),-1); cv2.rectangle(fr,(150,y),(150+int(W0*F_/M),y+2),(255,92,27),-1); return fr
MARKS=[("c10a","done"),("c12a","open"),("c11c","alldone"),("c03b","verified"),("c05a","shielded")]
music=lambda mx,sec,sc,b:mx.music2(sec,[t for c,t in sc.items() if c>1]); MG=.34; DK=.5; CRF="20"; AB="160k"; PART=1500
