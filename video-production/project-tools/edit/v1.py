from ed import *
W=(150,28,1620,911)
TH=Theme(True,W,1000)
REC=dict(hash="0xda372fd641ca0d20f8aa4dcb6af0551011dae27e1939068ed0064193ec737edf",block=151050502,to="0xfc9A63C388d2a30e6fEAe33c687B8212DbB89340",time="2026-12-28T05:00:49.000Z",amount="0xe37bc528e4deffb3f2a9239ffbe75e1a43ad9ba597ff00000000000000610500",**{"from":"0x33D26B3F6fEF7dAa295EfB63A3263b7B5B380eCA"})
BE=[
# 1 problem
B("On a public blockchain, every payment shows its amount. Put payroll there, and you publish what everyone earns.",F("p_ledger",q=["Put payroll there"]),lead=.9,tail=.5,ch="problem"),
B("A rival sees what you pay your best engineer, and offers a little more.",F("p_rival",q=["and offers"]),tail=.5),
B("Colleagues compare salaries. One feels cheated. Another stops trying.",F("p_team",q=["One feels","Another"]),tail=.5),
B("And anyone can watch your treasury, and see when it runs low.",F("p_treasury",q=["and see when"]),tail=1.1),
# 2 intro
B("This is CONFPAY.",F("c_logo"),lead=.7,tail=.5,ch="intro"),
B("A wallet-native confidential payroll and intelligent payout platform, powered by Zama FHE on BNB Chain.",S("d02","home+.2","home+3"),S("d02","home2-1.8","home2+1.2"),tail=.3),
B("Employers run payroll in one workspace. Employees open their own pay in another.",S("d03","dash","dash+2.3"),S("d12h","hello","hello+3"),tail=.45),
# 3 employer
B("Ada owns a small studio. There is no password. One free signature from a wallet is the sign-in.",S("d02","signin2-.2","mm-3.6",w=1),S("d02","mm-.4","mm+1.2",w=1.1,z=(1500,430,1.45),zt=.2),S("d02","dash-.6","dash+2",w=1),ch="employer"),
B("Ada sees the team, the schedules, and the next paydays. Payroll is prepared on time, and never pays itself.",S("d02","dash2-.5","dash2+2.5",z=("Coming up",1.5),w=.9),S("d03","workforce","workforce+2"),S("d03","schedules","schedules+1.6",w=1.3),tail=.5),
# 4 copilot
B("The payroll manager asks the copilot, in plain words, for the next contractor payroll.",S("d04","page+1.6","asked+.6",z=(900,980,1.5),zt=.4),ch="copilot"),
B("It reads only records this person may see, compares two pay cycles, and flags one contractor who would get fifty percent more.",S("d04","answer-34","answer+.8",w=1),S("d04","look+.2","look+2",w=1.2,z=("Gets 50% more than last time",1.55),c=[(["Lena Fischer^-1","Gets 50% more than last time"],"Found by comparing the records",1.3)]),tail=.35),
B("It saves a draft. Told to approve and pay, it refuses. People approve. People sign.",S("d04","saved-1.6","saved+1",w=.8),S("d04","asked2-1.7","refusal+2",w=1.5,z=(900,300,1.45),zt=1.2),tail=.5),
# 5 zama
B("Ada checks the run, approves it, and authorises it with an appointed wallet.",S("d05b","run+.1","run+2.2",w=1),S("d05b",4.9,8,w=1.1,z0=(1620,440,2.0),z=(1620,440,2.08)),S("d05b","mm-1.6","mm+.5",w=1.1,z=(1500,430,1.45),zt=.2),ch="payment"),
B("The treasury balance is sealed too. A stranger sees that this wallet exists, not what it holds.",S("d03","pay+.2","pay+2.1",z=("Confidential balance",1.7),c=[((486,447,489,50),"What the blockchain stores",1.5,8,"b")]),tail=.4),
B("Now the treasury pays, in cUSDCMock, a confidential test token. Each amount is encrypted in the browser, before the wallet signs anything.",S("d06","dialog","dialog+2.6",w=1),S("d06","ok0+1","mm1+.1",w=1.4,z=None),tail=.4),
B("With Zama's fully homomorphic encryption, the token contract updates balances it can never read.",F("c_fhe"),tail=.5),
B("Three people. Three real transactions on BNB testnet. Each one is checked against the chain before CONFPAY says paid.",S("d06","ok1","mm2-1",w=1),S("d06","ok3","alldone",w=.8),S("d06","top-.4","details-1.2",w=1),tail=.45),
B("If one is declined, payments stop there, and whoever was paid is never paid twice.",S("c11c","mmreject-.2","mmreject+1.4",w=1),S("c11c","rejected","rejected+3",w=1.7,z=("Declined in your wallet",1.5)),tail=.45),
B(["Here is the public record of one payment.","Sender, recipient and time are public. The amount is not. The chain holds only a sealed handle."],F("c_record",q=["Sender,"],x=dict(rec=REC,A=0,d="@The amount is not")),tail=1.3),
# 6 employee
B("Amara signs in with the invited wallet, sees the next payday, and opens the balance with a signature. Only this wallet can decrypt it.",S("d12h","hello+.6","hello+3",w=1),S("d12h","mm-.6","mm+1.4",w=.8,z=(1500,430,1.45),zt=.1),S("d12h","open-1.2","open+2.6",w=1.4,z=("Your confidential balance",1.6)),ch="employee",tail=.4),
B("Each payment has its receipt and its payslip. And when Amara tries the address of a colleague's payment, there is nothing to see.",S("d12","amount","receipt+1",w=1.2),S("d12","payslips-.3","payslips+1",w=.6),S("d12","notfound-.4","notfound+1.4",w=1.1,z=(960,540,1.25)),tail=.6),
# 7 close
B("CONFPAY adds no contract of its own. It builds on the confidential token that Zama publishes, and wallets keep their own keys.",F("c_stack",q=[]),tail=.5,ch="close"),
B("So the rival sees a transfer, but not the salary. Colleagues see only their own pay. And the treasury balance stays sealed.",F("p_answers",q=["Colleagues","And the treasury"]),lead=.3,tail=.6),
B(["CONFPAY. Confidential payroll. Intelligent payouts.","What you pay people is no longer public."],F("c_close",q=["What you pay"],x=dict(c1="@Confidential",c2="@Intelligent")),lead=.5,gap=.8,tail=4.4),
]
SPEED=.93

LAB=label("Real app, BNB testnet, test money",19,(17,20,27),(152,162,181),w=500,px=14,py=8,r=10)
def extra(fr,F_,M,b,sh,th):
    if not sh.film: im,pd,w,h=LAB; blit(fr,im,150-pd,1073-h-pd,.95)
    return fr
MARKS=[("d06","alldone"),("d12h","open"),("d02","dash-1.2")]
TITLE="CONFPAY, hackathon demo"
music=lambda mx,sec,sc,b:mx.music1(sec,sc)
