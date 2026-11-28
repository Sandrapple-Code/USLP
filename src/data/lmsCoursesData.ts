import type { LmsSubjectCourse } from '../types/academic';

export const LMS_SUBJECT_COURSES: LmsSubjectCourse[] = [
  // =========================================================================
  // SEMESTER 5 (CURRENT · ODD SEMESTER 2026–27)
  // =========================================================================
  {
    courseCode: 'CSE 3153',
    courseName: 'Operating Systems',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Dr. Meenakshi Rao',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 304',
    modules: [
      {
        id: 'cse3153-m1',
        moduleNumber: 1,
        title: 'Processes, Threads & CPU Scheduling',
        weekRange: 'Weeks 1–3',
        description: 'OS kernel services, process state transitions, POSIX threads, and preemptive/non-preemptive CPU scheduling algorithms.',
        pdfs: [
          {
            id: 'pdf-3153-1',
            fileName: 'CSE3153_M1_L01_Process_Lifecycle_PCB.pdf',
            title: 'Process States, PCB & Context Switching',
            lectureNo: 'Lecture 01',
            pages: 24,
            fileSize: '1.8 MB',
            uploadedAt: 'Aug 12, 2026',
            summary: 'Covers the 5-state process model, Process Control Block (PCB) fields, fork()/exec() system calls, and context-switch overhead.',
            keyPoints: [
              'New, Ready, Running, Waiting, and Terminated transitions',
              'PCB registers, open file descriptors, and page table pointers',
              'User-level vs Kernel-level threads (1:1, M:1, M:N models)',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Process Memory Layout & PCB',
                content: 'A process comprises Text (code), Data (globals), Heap (dynamic allocations), and Stack (activation records). The OS tracks each process via its PCB containing PID, state, program counter, CPU registers, scheduling priority, and memory limits.',
              },
              {
                slideNo: 2,
                heading: 'Context Switching & Dispatcher Latency',
                content: 'During a context switch, the kernel saves the outgoing process CPU registers into its PCB and loads the incoming process state. Hardware register banks and TLB ASIDs reduce flush overhead.',
              },
              {
                slideNo: 3,
                heading: 'POSIX fork() and exec() Semantics',
                content: 'fork() duplicates the caller using Copy-on-Write (CoW) pages and returns 0 to the child and child PID to the parent. exec() replaces the process address space with a new binary image.',
              },
            ],
          },
          {
            id: 'pdf-3153-2',
            fileName: 'CSE3153_M1_L02_CPU_Scheduling_MLFQ.pdf',
            title: 'FCFS, SJF/SRTF, Round Robin & MLFQ Scheduling',
            lectureNo: 'Lecture 02',
            pages: 32,
            fileSize: '2.6 MB',
            uploadedAt: 'Aug 19, 2026',
            summary: 'Gantt chart analysis, convoy effect, exponential averaging for burst prediction, and Multi-Level Feedback Queue aging rules.',
            keyPoints: [
              'Preemptive SJF (SRTF) achieves minimum average waiting time',
              'Round Robin quantum selection: too small increases switch overhead, too large degrades to FCFS',
              'MLFQ priority demotion on quantum expiry and periodic boost against starvation',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Scheduling Criteria & Metrics',
                content: 'Turnaround Time = Completion - Arrival; Waiting Time = Turnaround - Burst; Response Time = First Run - Arrival. Interactive workloads optimize Response Time while batch jobs prioritize Throughput.',
              },
              {
                slideNo: 2,
                heading: 'Burst Prediction via Exponential Averaging',
                content: 'tau_{n+1} = alpha * t_n + (1 - alpha) * tau_n (typically alpha = 0.5). Gives exponentially decaying weights to older CPU bursts.',
              },
              {
                slideNo: 3,
                heading: 'Multi-Level Feedback Queue (MLFQ)',
                content: 'New jobs enter the highest-priority queue. Jobs consuming their full time slice move down one queue; I/O-bound jobs yielding early stay high priority. Periodic priority boost prevents starvation.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3153-m2',
        moduleNumber: 2,
        title: 'Process Synchronization & Deadlocks',
        weekRange: 'Weeks 4–7',
        description: 'Critical section problem, Peterson’s algorithm, mutexes, semaphores, monitors, and Banker’s deadlock avoidance.',
        pdfs: [
          {
            id: 'pdf-3153-3',
            fileName: 'CSE3153_M2_L03_Semaphores_Monitors_Classical_IPC.pdf',
            title: 'Critical Section, Semaphores & Producer-Consumer IPC',
            lectureNo: 'Lecture 03',
            pages: 34,
            fileSize: '2.9 MB',
            uploadedAt: 'Sep 09, 2026',
            summary: 'Formal requirements (Mutual Exclusion, Progress, Bounded Waiting), atomic test_and_set/CAS instructions, and classical synchronization problems.',
            keyPoints: [
              'Peterson’s algorithm requires memory barriers on modern out-of-order CPUs',
              'Bounded-Buffer, Readers-Writers, and Dining Philosophers semaphore solutions',
              'Condition variables inside Hoare vs Mesa monitors',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Critical Section Requirements',
                content: 'Any valid critical-section protocol must guarantee (1) Mutual Exclusion, (2) Progress (no outside process blocks entry), and (3) Bounded Waiting (limit on bypassing entries).',
              },
              {
                slideNo: 2,
                heading: 'Counting Semaphores & Bounded Buffer',
                content: 'Maintain mutex = 1, empty = N, full = 0. Producer executes wait(empty), wait(mutex), insert, signal(mutex), signal(full). Always acquire resource semaphore before mutex to avoid deadlock.',
              },
            ],
          },
          {
            id: 'pdf-3153-4',
            fileName: 'CSE3153_M2_L04_Deadlocks_Bankers_Algorithm.pdf',
            title: 'Deadlock Characterization & Banker’s Safety Algorithm',
            lectureNo: 'Lecture 04',
            pages: 29,
            fileSize: '2.3 MB',
            uploadedAt: 'Sep 22, 2026',
            summary: 'Coffman conditions, Resource Allocation Graphs, Safe vs Unsafe states, and step-by-step Banker’s Safety and Resource-Request walkthroughs.',
            keyPoints: [
              'Need[i] = Max[i] - Allocation[i]',
              'Every deadlocked state is unsafe, but not every unsafe state is deadlocked',
              'Resource-Request verification and rollback steps',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Four Necessary Coffman Conditions',
                content: 'Deadlock can arise if and only if Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait hold simultaneously.',
              },
              {
                slideNo: 2,
                heading: 'Banker’s Safety Sequence Verification',
                content: 'Initialize Work = Available, Finish[i] = false. Repeatedly pick i with Finish[i] == false and Need[i] <= Work; update Work += Allocation[i] and Finish[i] = true. Complexity: O(m * n^2).',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3153-m3',
        moduleNumber: 3,
        title: 'Virtual Memory, Demand Paging & Replacement',
        weekRange: 'Weeks 8–11',
        description: 'Paging, TLB Effective Access Time, page fault handling, FIFO/LRU/Optimal page replacement, Belady’s Anomaly, and thrashing.',
        pdfs: [
          {
            id: 'pdf-3153-5',
            fileName: 'CSE3153_M3_L05_Paging_TLB_Multilevel_Tables.pdf',
            title: 'Paging Hardware, TLB Hit Ratio & Multi-Level Page Tables',
            lectureNo: 'Lecture 05',
            pages: 36,
            fileSize: '3.1 MB',
            uploadedAt: 'Oct 18, 2026',
            summary: 'Logical-to-physical translation, internal fragmentation, TLB EAT formulas, hashed and inverted page tables for 64-bit systems.',
            keyPoints: [
              'EAT_tlb = h(t + m) + (1 - h)(t + 2m)',
              'Hierarchical paging avoids allocating contiguous page tables for sparse spaces',
              'Inverted page tables size memory linearly with physical RAM frames',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'TLB Effective Access Time Numerical',
                content: 'Given 92% TLB hit ratio, 12 ns TLB lookup, and 90 ns memory access: EAT = 0.92*(12+90) + 0.08*(12+180) = 93.84 + 15.36 = 109.2 ns.',
              },
              {
                slideNo: 2,
                heading: 'Multi-Level Address Decomposition',
                content: 'A 32-bit virtual address with 4 KB pages (12-bit offset) and 4-byte PTEs splits the 20-bit VPN into 10-bit outer directory + 10-bit inner page table index.',
              },
            ],
          },
          {
            id: 'pdf-3153-6',
            fileName: 'CSE3153_M3_L06_Page_Replacement_Belady_Thrashing.pdf',
            title: 'Page Replacement Policies, Belady’s Anomaly & Working Sets',
            lectureNo: 'Lecture 06',
            pages: 38,
            fileSize: '3.4 MB',
            uploadedAt: 'Nov 19, 2026',
            summary: 'Demand paging EAT, FIFO vs LRU vs Optimal reference string traces, Second-Chance Clock algorithm, and Denning’s Working Set model.',
            keyPoints: [
              'Stack algorithms (LRU, Optimal) satisfy the inclusion property and never suffer Belady’s Anomaly',
              'Clock (Second Chance) approximates LRU using a single hardware reference bit',
              'Thrashing occurs when sum of Working Sets exceeds total physical frames',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Demand Paging Effective Access Time',
                content: 'EAT = (1 - p) * ma + p * page_fault_service_time. Even a 0.001 page fault rate slows memory dramatically because disk/SSD I/O is orders of magnitude slower than DRAM.',
              },
              {
                slideNo: 2,
                heading: 'Working Set Model & PFF Control',
                content: 'Track unique pages referenced within window delta. If total demand D = sum(WSS_i) > available frames m, suspend a process to restore CPU utilization.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3153-m4',
        moduleNumber: 4,
        title: 'File Systems & Mass-Storage Scheduling',
        weekRange: 'Weeks 12–14',
        description: 'Unix i-node indexed allocation, FAT linked structures, directory layouts, and SSTF/SCAN/C-LOOK disk scheduling.',
        pdfs: [
          {
            id: 'pdf-3153-7',
            fileName: 'CSE3153_M4_L07_Unix_Inodes_Disk_Scheduling.pdf',
            title: 'Unix i-Nodes, File Allocation & Disk Scheduling (SCAN/C-LOOK)',
            lectureNo: 'Lecture 07',
            pages: 27,
            fileSize: '2.1 MB',
            uploadedAt: 'Nov 25, 2026',
            summary: 'Direct vs single/double/triple indirect pointers in ext4/Unix i-nodes and cylinder head-movement calculations for FCFS, SSTF, SCAN, C-SCAN, and C-LOOK.',
            keyPoints: [
              '12 direct + 1 single + 1 double + 1 triple indirect blocks determine max file size',
              'C-LOOK provides uniform wait time without traversing to physical platter ends',
              'Journaling file systems guarantee metadata consistency across power loss',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Unix i-Node Max File Size Calculation',
                content: 'With 4 KB blocks and 4-byte block pointers (1024 pointers/block): Direct = 48 KB, Single = 4 MB, Double = 4 GB, Triple = 4 TB.',
              },
              {
                slideNo: 2,
                heading: 'Disk Scheduling Comparison',
                content: 'SSTF minimizes immediate seek but can starve outer cylinders. SCAN (elevator) and C-LOOK bound worst-case wait latency cleanly.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 3152',
    courseName: 'Computer Networks',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Dr. Meenakshi Rao',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 402',
    modules: [
      {
        id: 'cse3152-m1',
        moduleNumber: 1,
        title: 'Data Link Layer, Framing & ARQ Protocols',
        weekRange: 'Weeks 1–3',
        description: 'CRC error detection, Stop-and-Wait, Go-Back-N, Selective Repeat ARQ efficiency, and CSMA/CD Ethernet MAC.',
        pdfs: [
          {
            id: 'pdf-3152-1',
            fileName: 'CSE3152_M1_L01_CRC_Sliding_Window_ARQ.pdf',
            title: 'CRC Polynomials & Sliding Window ARQ Efficiency',
            lectureNo: 'Lecture 01',
            pages: 30,
            fileSize: '2.4 MB',
            uploadedAt: 'Aug 18, 2026',
            summary: 'Bit/byte stuffing, CRC division, and derivation of channel utilization for Stop-and-Wait, Go-Back-N, and Selective Repeat ARQ.',
            keyPoints: [
              'Channel efficiency = N / (1 + 2a) where a = T_prop / T_trans',
              'Selective Repeat requires sender window <= 2^(k-1) to prevent sequence ambiguity',
              'CSMA/CD minimum Ethernet frame size = 64 bytes for 2*T_prop collision detection',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Sliding Window Utilization',
                content: 'Optimal window size W* = 1 + 2a keeps the transmission pipe continuously full. Beyond W*, link utilization saturates at 100%.',
              },
              {
                slideNo: 2,
                heading: 'Sequence Space Requirements',
                content: 'With k-bit sequence numbers: Go-Back-N allows sender window up to 2^k - 1, while Selective Repeat splits sequence space evenly with sender & receiver windows <= 2^(k-1).',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3152-m2',
        moduleNumber: 2,
        title: 'Network Layer, CIDR/VLSM & Routing Algorithms',
        weekRange: 'Weeks 4–7',
        description: 'IPv4 header fragmentation, CIDR aggregation, VLSM subnetting design, Distance Vector (RIP), Link State (OSPF), and BGP.',
        pdfs: [
          {
            id: 'pdf-3152-2',
            fileName: 'CSE3152_M2_L02_CIDR_VLSM_Subnet_Design.pdf',
            title: 'CIDR Addressing, VLSM Subnetting & IPv4 Fragmentation',
            lectureNo: 'Lecture 02',
            pages: 35,
            fileSize: '2.7 MB',
            uploadedAt: 'Sep 11, 2026',
            summary: 'Worked MIT Manipal campus lab subnetting allocations, longest-prefix matching tables, and MTU fragmentation offset rules.',
            keyPoints: [
              'Always allocate largest host-requirement subnets first in VLSM',
              'Fragmentation offset is measured in units of 8-byte blocks',
              'Route summarization combines contiguous power-of-2 prefixes cleanly',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'VLSM Design Procedure',
                content: 'Sort subnets in descending order of host count. For H usable hosts, reserve smallest k with 2^k - 2 >= H, yielding prefix length /(32 - k).',
              },
            ],
          },
          {
            id: 'pdf-3152-3',
            fileName: 'CSE3152_M2_L03_Distance_Vector_Link_State_OSPF.pdf',
            title: 'Bellman-Ford (RIP), Dijkstra (OSPF) & Count-to-Infinity',
            lectureNo: 'Lecture 03',
            pages: 31,
            fileSize: '2.5 MB',
            uploadedAt: 'Sep 25, 2026',
            summary: 'Step-by-step routing table convergence, split horizon with poisoned reverse, LSA flooding, and inter-AS BGP path attributes.',
            keyPoints: [
              'RIP uses hop count (max 15) and suffers slow convergence on link failure',
              'OSPF floods Link-State Advertisements and runs Dijkstra locally in O(E log V)',
              'BGP uses AS-PATH loop prevention and policy-based Local-Pref selection',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Count-to-Infinity & Poisoned Reverse',
                content: 'In Distance Vector routing, bad news travels slowly when neighbors advertise stale routes back to the failed link’s source. Poisoned reverse advertises cost infinity back along the route’s next hop.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3152-m3',
        moduleNumber: 3,
        title: 'Transport Layer & TCP Congestion Control',
        weekRange: 'Weeks 8–12',
        description: 'UDP/TCP multiplexing, 3-way handshake, EWMA RTT estimation, Slow Start, AIMD, Fast Retransmit/Recovery (Tahoe vs Reno).',
        pdfs: [
          {
            id: 'pdf-3152-4',
            fileName: 'CSE3152_M3_L04_TCP_RTT_SlowStart_Reno.pdf',
            title: 'TCP Congestion Control: Slow Start, AIMD, Tahoe & Reno',
            lectureNo: 'Lecture 04',
            pages: 44,
            fileSize: '3.6 MB',
            uploadedAt: 'Nov 23, 2026',
            summary: 'Complete cwnd/ssthresh RTT traces across Slow Start, Congestion Avoidance, 3 duplicate ACKs, and RTO timeouts plus throughput formulas.',
            keyPoints: [
              'EstimatedRTT = 0.875*EstimatedRTT + 0.125*SampleRTT; RTO = EstimatedRTT + 4*DevRTT',
              'TCP Reno halves cwnd on 3 dup ACKs (Fast Recovery); Tahoe resets to 1 MSS',
              'Average steady-state TCP throughput approximates 0.75 * W_max / RTT',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Flow Control vs Congestion Control',
                content: 'Effective sender window = min(rwnd, cwnd). rwnd protects the receiver buffer from overflow; cwnd protects intermediate router queues from congestion collapse.',
              },
              {
                slideNo: 2,
                heading: 'TCP Reno Sawtooth Behaviour',
                content: 'During Congestion Avoidance, cwnd grows by +1 MSS per RTT. Upon triple duplicate ACK, ssthresh = cwnd/2 and cwnd resumes from ssthresh rather than dropping to 1 MSS.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3152-m4',
        moduleNumber: 4,
        title: 'Application Layer Protocols & TLS 1.3',
        weekRange: 'Weeks 13–14',
        description: 'HTTP/1.1 pipelining vs HTTP/2 multiplexing, recursive/iterative DNS hierarchy, SMTP/IMAP, and TLS 1.3 1-RTT handshake.',
        pdfs: [
          {
            id: 'pdf-3152-5',
            fileName: 'CSE3152_M4_L05_DNS_HTTP2_TLS13.pdf',
            title: 'DNS Resolution, Persistent HTTP & TLS 1.3 Handshake',
            lectureNo: 'Lecture 05',
            pages: 26,
            fileSize: '2.0 MB',
            uploadedAt: 'Nov 26, 2026',
            summary: 'Latency comparison of non-persistent vs persistent HTTP, DNS record types (A, AAAA, NS, CNAME, MX), and TLS 1.3 forward secrecy.',
            keyPoints: [
              'Non-persistent HTTP requires 2 RTTs per object (TCP handshake + HTTP GET)',
              'TLS 1.3 merges key share into ClientHello, cutting handshake latency to 1 RTT',
              'DNS caching TTL governs resolver freshness vs authoritative query load',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'HTTP Fetch Latency Numerical',
                content: 'Fetching 1 base HTML + 6 images over persistent HTTP with pipelining takes 1 RTT (TCP) + 1 RTT (HTML) + 1 RTT (6 pipelined GETs) = 3 RTTs total.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 3151',
    courseName: 'Compiler Design',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Dr. Pradeep Nayak',
    credits: 3,
    type: 'Theory',
    room: 'AB-5 304',
    modules: [
      {
        id: 'cse3151-m1',
        moduleNumber: 1,
        title: 'Lexical Analysis & Regular Expression to DFA',
        weekRange: 'Weeks 1–4',
        description: 'Compiler phases, input buffering with sentinels, Thompson’s NFA construction, subset construction, and direct syntax-tree DFA.',
        pdfs: [
          {
            id: 'pdf-3151-1',
            fileName: 'CSE3151_M1_L01_Lexical_Analysis_Direct_DFA.pdf',
            title: 'Direct Regex-to-DFA (nullable, firstpos, lastpos, followpos)',
            lectureNo: 'Lecture 01',
            pages: 28,
            fileSize: '2.2 MB',
            uploadedAt: 'Aug 21, 2026',
            summary: 'Complete worked example converting (a|b)*abb# directly into a minimized DFA without intermediate epsilon-NFA states.',
            keyPoints: [
              'Sentinel EOF characters halve end-of-buffer boundary checks in twin buffers',
              'followpos applies only to cat-nodes (c1.c2) and star-nodes (c1*)',
              'Hopcroft partition refinement yields unique minimal DFA',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Syntax Tree Position Functions',
                content: 'For cat-node n = c1 c2: for every position i in lastpos(c1), add firstpos(c2) to followpos(i). For star-node n = c1*: for every i in lastpos(n), add firstpos(n) to followpos(i).',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3151-m2',
        moduleNumber: 2,
        title: 'Top-Down LL(1) & Bottom-Up LR / LALR(1) Parsing',
        weekRange: 'Weeks 5–9',
        description: 'Left recursion elimination, FIRST & FOLLOW computation, LL(1) tables, SLR(1), CLR(1), and LALR(1) state-core merging.',
        pdfs: [
          {
            id: 'pdf-3151-2',
            fileName: 'CSE3151_M2_L02_FIRST_FOLLOW_LL1_Parsing.pdf',
            title: 'Grammar Transformations, FIRST/FOLLOW & LL(1) Tables',
            lectureNo: 'Lecture 02',
            pages: 31,
            fileSize: '2.5 MB',
            uploadedAt: 'Sep 16, 2026',
            summary: 'Eliminating direct/indirect left recursion, left factoring, computing FIRST/FOLLOW sets, and detecting LL(1) table conflicts.',
            keyPoints: [
              'No left-recursive or ambiguous grammar can ever be LL(1)',
              'Entry M[A, a] stores A -> alpha if a in FIRST(alpha), or if eps in FIRST(alpha) and a in FOLLOW(A)',
              'Panic-mode recovery uses synchronizing FOLLOW sets',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Left Recursion Elimination Rule',
                content: 'Replace A -> A alpha | beta with A -> beta A\' and A\' -> alpha A\' | epsilon. Always handle indirect left recursion by ordering non-terminals A_1..A_n.',
              },
            ],
          },
          {
            id: 'pdf-3151-3',
            fileName: 'CSE3151_M2_L03_SLR1_CLR1_LALR1_Construction.pdf',
            title: 'Canonical LR(1) & LALR(1) Parser Construction',
            lectureNo: 'Lecture 03',
            pages: 37,
            fileSize: '3.0 MB',
            uploadedAt: 'Nov 21, 2026',
            summary: 'LR(0) item closures, SLR(1) shift-reduce conflicts, LR(1) lookahead propagation, and why LALR(1) core merging never introduces shift-reduce conflicts.',
            keyPoints: [
              'Hierarchy: LR(0) < SLR(1) < LALR(1) < CLR(1)',
              'LALR(1) shrinks CLR(1) tables by ~10x while keeping practical language power',
              'Merging identical LR(0) cores can introduce reduce-reduce but never shift-reduce conflicts',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'LALR(1) Core Merging Theorem',
                content: 'Because shift actions depend solely on the terminal after the dot (part of the LR(0) core), merging two CLR(1) states with identical cores cannot create a new shift-reduce conflict.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3151-m3',
        moduleNumber: 3,
        title: 'Syntax-Directed Translation & Code Optimization',
        weekRange: 'Weeks 10–14',
        description: 'S-attributed vs L-attributed definitions, Three-Address Code (quadruples/triples), basic blocks, DAGs, and loop optimization.',
        pdfs: [
          {
            id: 'pdf-3151-4',
            fileName: 'CSE3151_M3_L04_TAC_BasicBlocks_Optimization.pdf',
            title: 'Three-Address Code, DAGs & Peephole/Loop Optimization',
            lectureNo: 'Lecture 04',
            pages: 33,
            fileSize: '2.8 MB',
            uploadedAt: 'Nov 24, 2026',
            summary: 'Backpatching boolean control flow, leader identification for basic blocks, common subexpression elimination via DAGs, and live-variable dataflow analysis.',
            keyPoints: [
              'Leaders: first instruction, any jump target, and instruction immediately following a jump',
              'Local optimizations: constant folding, dead-code elimination, strength reduction',
              'Global dataflow equations: OUT[B] = union IN[S]; IN[B] = use_B union (OUT[B] - def_B)',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Constructing Basic Blocks & CFGs',
                content: 'Identify leaders first; each basic block spans from a leader up to (but not including) the next leader. Add directed edges for fall-through and branch targets.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 3154',
    courseName: 'Software Engineering',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Prof. Swathi Pai',
    credits: 3,
    type: 'Theory',
    room: 'NLH 203',
    modules: [
      {
        id: 'cse3154-m1',
        moduleNumber: 1,
        title: 'SDLC Models, Agile Scrum & IEEE 830 SRS',
        weekRange: 'Weeks 1–5',
        description: 'Waterfall, Incremental, Spiral risk management, Scrum sprints, requirements elicitation, and UML sequence/class modeling.',
        pdfs: [
          {
            id: 'pdf-3154-1',
            fileName: 'CSE3154_M1_L01_SDLC_Agile_IEEE830_SRS.pdf',
            title: 'Process Models, Scrum Ceremonies & IEEE 830 Requirements',
            lectureNo: 'Lecture 01',
            pages: 26,
            fileSize: '2.1 MB',
            uploadedAt: 'Sep 02, 2026',
            summary: 'Selecting process models for safety-critical vs fast-evolving apps, writing verifiable non-functional constraints, and UML interaction diagrams.',
            keyPoints: [
              'Spiral model explicitly embeds quarterly risk analysis before prototyping',
              'Every SRS requirement must be unambiguous, complete, verifiable, and traceable',
              'High cohesion (functional) and low coupling (data) maximize maintainability',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Cohesion & Coupling Spectrum',
                content: 'Aim for Functional Cohesion (single well-defined task) and Data Coupling (passing only needed primitive parameters). Avoid Content and Common global coupling.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse3154-m2',
        moduleNumber: 2,
        title: 'Effort Estimation (COCOMO II / FP) & White-Box Testing',
        weekRange: 'Weeks 6–13',
        description: 'Function Point UFP/VAF analysis, Basic/Intermediate COCOMO, McCabe Cyclomatic Complexity, and black-box BVA testing.',
        pdfs: [
          {
            id: 'pdf-3154-2',
            fileName: 'CSE3154_M2_L02_COCOMO_FP_Cyclomatic_Testing.pdf',
            title: 'COCOMO II, Function Points & McCabe Cyclomatic Complexity',
            lectureNo: 'Lecture 02',
            pages: 31,
            fileSize: '2.4 MB',
            uploadedAt: 'Nov 18, 2026',
            summary: 'Worked COCOMO effort/schedule numericals, UFP/VAF complexity tables, CFG basis path extraction, and Equivalence/Boundary Value testing.',
            keyPoints: [
              'FP = UFP * (0.65 + 0.01 * sum(F_i))',
              'Basic COCOMO Effort E = a * (KLOC)^b person-months',
              'V(G) = E - N + 2P = Predicate Nodes + 1 = Planar CFG Regions',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'McCabe Basis Path Testing',
                content: 'Compute V(G) from the Control Flow Graph, then select V(G) linearly independent execution paths ensuring every edge and decision branch executes at least once.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'HUM 3051',
    courseName: 'Engineering Economics & Financial Management',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Dr. Vinayak Kamath',
    credits: 3,
    type: 'Theory',
    room: 'AB-5 108',
    modules: [
      {
        id: 'hum3051-m1',
        moduleNumber: 1,
        title: 'Demand Elasticity, Costing & Break-Even Analysis',
        weekRange: 'Weeks 1–6',
        description: 'Microeconomic demand/supply elasticity, fixed vs variable costs, contribution margin, and margin of safety.',
        pdfs: [
          {
            id: 'pdf-3051-1',
            fileName: 'HUM3051_M1_L01_Demand_Elasticity_BreakEven.pdf',
            title: 'Price Elasticity & Break-Even Point Numericals',
            lectureNo: 'Lecture 01',
            pages: 22,
            fileSize: '1.7 MB',
            uploadedAt: 'Sep 14, 2026',
            summary: 'Computing arc/point elasticity, P/V ratio, break-even volume, and make-or-buy cost indifference points.',
            keyPoints: [
              'BEP (Units) = Fixed Cost / (Selling Price - Variable Cost per unit)',
              'Contribution Margin Ratio = (Sales - Variable Cost) / Sales',
              'Margin of Safety = Actual Sales - Break-Even Sales',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Break-Even & Profit-Volume Ratio',
                content: 'Fixed expenses remain constant across capacity ranges. Once volume exceeds BEP, every additional unit contributes (SP - VC) directly to operating profit.',
              },
            ],
          },
        ],
      },
      {
        id: 'hum3051-m2',
        moduleNumber: 2,
        title: 'Capital Budgeting (NPV, IRR) & Depreciation',
        weekRange: 'Weeks 7–13',
        description: 'Time value of money factors, NPV vs IRR vs Benefit-Cost ranking, and Straight-Line vs Double-Declining depreciation.',
        pdfs: [
          {
            id: 'pdf-3051-2',
            fileName: 'HUM3051_M2_L02_NPV_IRR_Depreciation_Schedules.pdf',
            title: 'Time Value of Money, NPV/IRR Ranking & Asset Depreciation',
            lectureNo: 'Lecture 02',
            pages: 28,
            fileSize: '2.1 MB',
            uploadedAt: 'Nov 14, 2026',
            summary: 'Compounding/discounting tables (P/A, A/P, P/F), mutually exclusive project evaluation, and tax-shield depreciation schedules.',
            keyPoints: [
              'NPV = sum(CF_t / (1 + i)^t) - Initial Investment',
              'Choose highest NPV at MARR for mutually exclusive projects',
              'DDB Depreciation D_t = (2 / N) * BookValue_{t-1} floored at salvage value',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Evaluating Mutually Exclusive Bids',
                content: 'When project scales differ, IRR alone can mislead; always compute NPV at the firm’s MARR or run incremental IRR on the higher-capex option.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 3161',
    courseName: 'Compiler Design Lab',
    semester: 5,
    term: 'Odd 2026–27',
    faculty: 'Dr. Pradeep Nayak',
    credits: 1,
    type: 'Lab',
    room: 'AB-5 Lab 2',
    modules: [
      {
        id: 'cse3161-m1',
        moduleNumber: 1,
        title: 'Lexical Scanners, Recursive Descent & Bison Labs',
        weekRange: 'Weeks 1–12',
        description: 'Hands-on AB-5 Lab 2 manual for Flex tokenizers, symbol table hashing, recursive descent parsers, and Bison TAC generators.',
        pdfs: [
          {
            id: 'pdf-3161-1',
            fileName: 'CSE3161_LabManual_Flex_Bison_SymbolTable.pdf',
            title: 'Complete Compiler Lab Manual (Weeks 1–12)',
            lectureNo: 'Lab Manual',
            pages: 26,
            fileSize: '1.9 MB',
            uploadedAt: 'Nov 09, 2026',
            summary: 'Complete C/Flex/Bison templates, gcc compilation commands, test grammars, and viva rubric checklist.',
            keyPoints: [
              'flex lexer.l && bison -d parser.y && gcc lex.yy.c parser.tab.c',
              'Scoped symbol table entries tracking type, size, and frame offset',
              'Emitting three-address code quadruples on grammar reductions',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Flex + Bison Integration Pattern',
                content: 'Define %union in parser.y and return token constants from lexer.l. Resolve dangling-else and expression precedence via %left and %nonassoc declarations.',
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // SEMESTER 4 (EVEN SEMESTER 2025–26 · COMPLETED)
  // =========================================================================
  {
    courseCode: 'CSE 2251',
    courseName: 'Design & Analysis of Algorithms',
    semester: 4,
    term: 'Even 2025–26',
    faculty: 'Dr. Pradeep Nayak',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 304',
    modules: [
      {
        id: 'cse2251-m1',
        moduleNumber: 1,
        title: 'Asymptotics, Recurrences & Divide-and-Conquer',
        weekRange: 'Weeks 1–4',
        description: 'Big-O/Theta/Omega bounds, Master Theorem, Merge/Quick Sort analysis, Strassen multiplication, and closest-pair geometry.',
        pdfs: [
          {
            id: 'pdf-2251-1',
            fileName: 'CSE2251_M1_L01_Master_Theorem_DivideConquer.pdf',
            title: 'Recurrence Trees, Master Theorem & QuickSort Analysis',
            lectureNo: 'Lecture 01',
            pages: 34,
            fileSize: '2.7 MB',
            uploadedAt: 'Feb 04, 2026',
            summary: 'Rigorous recurrence proofs for MergeSort, Binary Search, Strassen O(n^2.81), and randomized QuickSort expected O(n log n).',
            keyPoints: [
              'Master Theorem 3 cases plus extended log^k n case',
              'Strassen reduces 2x2 matrix multiplications from 8 to 7',
              'Randomized pivot selection eliminates adversarial O(n^2) input bias',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Master Theorem Quick Reference',
                content: 'For T(n) = aT(n/b) + f(n), compare f(n) with n^(log_b a). If equal up to log^k n factor, multiply by an extra log n factor.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2251-m2',
        moduleNumber: 2,
        title: 'Greedy Algorithms & Dynamic Programming',
        weekRange: 'Weeks 5–9',
        description: 'Huffman coding, Prim/Kruskal MST, Dijkstra shortest paths, 0/1 Knapsack, Matrix Chain Multiplication, and Floyd-Warshall.',
        pdfs: [
          {
            id: 'pdf-2251-2',
            fileName: 'CSE2251_M2_L02_Greedy_MST_Dijkstra.pdf',
            title: 'Kruskal Union-Find, Prim MST & Dijkstra Shortest Paths',
            lectureNo: 'Lecture 02',
            pages: 32,
            fileSize: '2.5 MB',
            uploadedAt: 'Mar 12, 2026',
            summary: 'Cut-property correctness proof for MSTs, Union-Find with union-by-rank & path compression, and priority-queue Dijkstra complexity.',
            keyPoints: [
              'Kruskal runs in O(E log E); Prim + binary heap runs in O((V+E) log V)',
              'Dijkstra requires non-negative edge weights; Bellman-Ford handles negative weights',
              'Huffman optimal prefix tree runs in O(n log n) via min-heap',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Union-Find with Path Compression',
                content: 'Combining union-by-rank and path compression achieves O(alpha(n)) amortized time per operation where alpha is the inverse Ackermann function.',
              },
            ],
          },
          {
            id: 'pdf-2251-3',
            fileName: 'CSE2251_M2_L03_Dynamic_Programming_Knapsack_MCM.pdf',
            title: 'Dynamic Programming: 0/1 Knapsack, LCS & Matrix Chain',
            lectureNo: 'Lecture 03',
            pages: 38,
            fileSize: '3.1 MB',
            uploadedAt: 'Apr 03, 2026',
            summary: 'State formulation, bottom-up tabulation vs memoization, parenthesization reconstruction, and space-optimized 1D Knapsack.',
            keyPoints: [
              '0/1 Knapsack O(nW) is pseudo-polynomial in input bit-length',
              'Matrix Chain Multiplication runs in O(n^3) over chain lengths l = 2..n',
              'Floyd-Warshall computes all-pairs shortest paths in O(V^3)',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Matrix Chain Recurrence',
                content: 'm[i][j] = min_{i <= k < j} (m[i][k] + m[k+1][j] + p_{i-1} * p_k * p_j). Store split index s[i][j] = k to reconstruct optimal parenthesization.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2251-m3',
        moduleNumber: 3,
        title: 'Backtracking, Branch & Bound & NP-Completeness',
        weekRange: 'Weeks 10–14',
        description: 'N-Queens, Sum-of-Subsets, Branch-and-Bound TSP lower bounds, P vs NP, Cook-Levin, and polynomial reductions.',
        pdfs: [
          {
            id: 'pdf-2251-4',
            fileName: 'CSE2251_M3_L04_BranchBound_NP_Completeness.pdf',
            title: 'Branch & Bound TSP & Polynomial NP-Complete Reductions',
            lectureNo: 'Lecture 04',
            pages: 30,
            fileSize: '2.4 MB',
            uploadedAt: 'May 08, 2026',
            summary: 'Row/column reduced cost matrix lower bounds for TSP and formal reductions: 3-SAT -> Clique -> Vertex Cover.',
            keyPoints: [
              'LC Branch & Bound expands the live node with smallest lower-bound cost first',
              'To prove NP-Complete: verify membership in NP + reduce known NPC problem in poly time',
              'Vertex Cover has a clean 2-approximation algorithm via maximal matching',
            ],
            slides: [
              {
                slideNo: 1,
                heading: '3-SAT to Clique Reduction',
                content: 'Create a vertex for each literal in each clause; connect vertices from different clauses unless they are contradictory (x and !x). A k-clique exists iff all k clauses are satisfiable.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2252',
    courseName: 'Database Management Systems',
    semester: 4,
    term: 'Even 2025–26',
    faculty: 'Dr. Meenakshi Rao',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 402',
    modules: [
      {
        id: 'cse2252-m1',
        moduleNumber: 1,
        title: 'ER Modeling, Relational Algebra & SQL',
        weekRange: 'Weeks 1–4',
        description: 'Enhanced ER diagrams, relational mapping rules, relational algebra operators, and correlated/window SQL queries.',
        pdfs: [
          {
            id: 'pdf-2252-1',
            fileName: 'CSE2252_M1_L01_ER_RelationalAlgebra_SQL.pdf',
            title: 'ER-to-Relational Mapping & Relational Algebra Division',
            lectureNo: 'Lecture 01',
            pages: 32,
            fileSize: '2.6 MB',
            uploadedAt: 'Feb 10, 2026',
            summary: 'Weak entities, M:N relationship tables, division operator for "for all" queries, and SQL GROUP BY / HAVING / EXISTS patterns.',
            keyPoints: [
              'Weak entity primary key = owner PK + partial discriminator',
              'Relational division expresses universal quantification ("enrolled in all CSE courses")',
              'Correlated EXISTS short-circuits cleanly on indexed foreign keys',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Relational Algebra Division',
                content: 'R(X, Y) ÷ S(Y) returns all X values paired with every Y in S. Equivalent expression: pi_X(R) - pi_X((pi_X(R) x S) - R).',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2252-m2',
        moduleNumber: 2,
        title: 'Functional Dependencies & 3NF / BCNF Normalization',
        weekRange: 'Weeks 5–8',
        description: 'Armstrong axioms, attribute closure, canonical cover, lossless join verification, and 3NF vs BCNF decomposition.',
        pdfs: [
          {
            id: 'pdf-2252-2',
            fileName: 'CSE2252_M2_L02_CanonicalCover_3NF_BCNF.pdf',
            title: 'Attribute Closure, Canonical Cover & Lossless BCNF',
            lectureNo: 'Lecture 02',
            pages: 34,
            fileSize: '2.8 MB',
            uploadedAt: 'Mar 24, 2026',
            summary: 'Step-by-step algorithm for finding all candidate keys, minimizing extraneous attributes, and comparing 3NF vs BCNF trade-offs.',
            keyPoints: [
              'Lossless join holds iff common attributes form a superkey of R1 or R2',
              '3NF always achieves lossless join AND dependency preservation',
              'BCNF eliminates all FD-based redundancy but may sacrifice dependency preservation',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'BCNF Decomposition Algorithm',
                content: 'Whenever X -> Y violates BCNF (X is not a superkey), split R into R1 = (X union Y) and R2 = (R - (Y - X)). Repeat until every schema satisfies BCNF.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2252-m3',
        moduleNumber: 3,
        title: 'Transactions, Concurrency Control & B+ Trees',
        weekRange: 'Weeks 9–14',
        description: 'ACID properties, conflict serializability precedence graphs, Strict 2PL, ARIES recovery, and B+ tree indexing.',
        pdfs: [
          {
            id: 'pdf-2252-3',
            fileName: 'CSE2252_M3_L03_Serializability_2PL_BPlusTrees.pdf',
            title: 'Conflict Serializability, Strict 2PL & B+ Tree Splits',
            lectureNo: 'Lecture 03',
            pages: 38,
            fileSize: '3.2 MB',
            uploadedAt: 'May 04, 2026',
            summary: 'Testing schedules with precedence graphs, Wait-Die/Wound-Wait deadlock prevention, ARIES Analysis/Redo/Undo, and B+ tree insertion traces.',
            keyPoints: [
              'Acyclic precedence graph <=> conflict-serializable schedule',
              'Strict 2PL guarantees cascadeless, recoverable, and conflict-serializable schedules',
              'B+ tree leaf nodes link sequentially for O(log_B N + K) range scans',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'ARIES Write-Ahead Logging (WAL)',
                content: 'Flush log records before dirty data pages reach disk. Recovery runs in 3 passes: Analysis (find dirty pages/active txns), Redo (repeat history from RecLSN), and Undo (roll back uncommitted txns via CLRs).',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2254',
    courseName: 'Formal Languages & Automata Theory',
    semester: 4,
    term: 'Even 2025–26',
    faculty: 'Dr. Ashalatha Nayak',
    credits: 3,
    type: 'Theory',
    room: 'NLH 104',
    modules: [
      {
        id: 'cse2254-m1',
        moduleNumber: 1,
        title: 'Finite Automata, Regular Expressions & Pumping Lemma',
        weekRange: 'Weeks 1–6',
        description: 'DFA/NFA equivalence, Myhill-Nerode table-filling minimization, closure properties, and Regular Pumping Lemma proofs.',
        pdfs: [
          {
            id: 'pdf-2254-1',
            fileName: 'CSE2254_M1_L01_DFA_Minimization_PumpingLemma.pdf',
            title: 'Myhill-Nerode Minimization & Regular Pumping Lemma',
            lectureNo: 'Lecture 01',
            pages: 28,
            fileSize: '2.1 MB',
            uploadedAt: 'Mar 08, 2026',
            summary: 'Proving non-regularity of {0^n 1^n} and prime-length strings, plus step-by-step DFA state equivalence tables.',
            keyPoints: [
              'Regular languages are closed under union, intersection, complement, reversal, and homomorphism',
              'Every regular language has a unique minimal DFA up to isomorphism',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Pumping Lemma Contradiction Template',
                content: 'Assume L is regular with pumping length p. Pick adversarial s in L with |s| >= p; show that for every split s = xyz with |xy| <= p and |y| >= 1, some x y^i z leaves L.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2254-m2',
        moduleNumber: 2,
        title: 'CFGs, Pushdown Automata & Turing Machines',
        weekRange: 'Weeks 7–14',
        description: 'CNF/GNF normal forms, CYK parsing, PDA acceptance equivalence, Turing machines, and Rice’s Theorem / Halting Problem.',
        pdfs: [
          {
            id: 'pdf-2254-2',
            fileName: 'CSE2254_M2_L02_CNF_PDA_Turing_Undecidability.pdf',
            title: 'Pushdown Automata, Turing Machines & Undecidability',
            lectureNo: 'Lecture 02',
            pages: 36,
            fileSize: '2.9 MB',
            uploadedAt: 'Apr 28, 2026',
            summary: 'Eliminating unit/useless/epsilon productions, CYK O(n^3) membership table, multi-tape TM equivalence, and diagonalization proof of HALT_TM.',
            keyPoints: [
              'CFLs are NOT closed under intersection or complement',
              'NPDA > DPDA in expressive power (unlike NFA == DFA)',
              'HALT_TM is recognizable (RE) but undecidable',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Chomsky Hierarchy Summary',
                content: 'Type 3 (Regular / FA) ⊂ Type 2 (Context-Free / PDA) ⊂ Type 1 (Context-Sensitive / LBA) ⊂ Type 0 (Recursively Enumerable / TM).',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2253',
    courseName: 'Embedded Systems',
    semester: 4,
    term: 'Even 2025–26',
    faculty: 'Dr. Sanjay Adiga',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 208',
    modules: [
      {
        id: 'cse2253-m1',
        moduleNumber: 1,
        title: 'ARM Cortex-M3 Architecture & Thumb-2 Assembly',
        weekRange: 'Weeks 1–7',
        description: 'Load-store architecture, register bank R0–R15, barrel shifter, stack frames, and NVIC nested interrupts.',
        pdfs: [
          {
            id: 'pdf-2253-1',
            fileName: 'CSE2253_M1_L01_ARM_CortexM3_Thumb2_NVIC.pdf',
            title: 'ARM Cortex-M3 Registers, Addressing Modes & NVIC',
            lectureNo: 'Lecture 01',
            pages: 30,
            fileSize: '2.4 MB',
            uploadedAt: 'Mar 04, 2026',
            summary: 'Harvard bus architecture, conditional IT blocks, tail-chaining interrupts, and Keil assembly programming patterns.',
            keyPoints: [
              'R13 = Stack Pointer (MSP/PSP), R14 = Link Register, R15 = Program Counter',
              'Tail-chaining reduces back-to-back ISR context switch latency to 6 cycles',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Cortex-M3 Exception Entry',
                content: 'Hardware automatically stacks R0–R3, R12, LR, PC, and xPSR on exception entry, enabling standard C functions to serve directly as ISRs.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2253-m2',
        moduleNumber: 2,
        title: 'LPC1768 Timers, PWM, ADC & Peripheral Interfacing',
        weekRange: 'Weeks 8–14',
        description: 'GPIO registers, prescaler timer match delays, PWM duty cycles, 12-bit ADC, and LCD/stepper interfacing.',
        pdfs: [
          {
            id: 'pdf-2253-2',
            fileName: 'CSE2253_M2_L02_LPC1768_Timers_PWM_ADC.pdf',
            title: 'LPC1768 GPIO, Timer Prescalers, PWM & LCD Interfacing',
            lectureNo: 'Lecture 02',
            pages: 34,
            fileSize: '2.7 MB',
            uploadedAt: 'Apr 20, 2026',
            summary: 'Complete C register configurations for PINSEL, FIODIR, T0PR/T0MR0, and PWM1MRx duty-cycle control.',
            keyPoints: [
              'Timer delay T = (PR + 1) * MR0 / PCLK',
              'Use FIOSET/FIOCLR for glitch-free atomic pin writes',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Timer Delay Configuration',
                content: 'With PCLK = 25 MHz and PR = 24999, Timer Counter ticks every 1 ms. Loading MR0 = 500 generates an exact 500 ms match interrupt.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'MAT 2256',
    courseName: 'Engineering Mathematics IV',
    semester: 4,
    term: 'Even 2025–26',
    faculty: 'Dr. Harish Bhat',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 202',
    modules: [
      {
        id: 'mat2256-m1',
        moduleNumber: 1,
        title: 'Probability Distributions, Inference & Graph Theory',
        weekRange: 'Weeks 1–14',
        description: 'Joint PDFs, Normal/Poisson distributions, Chi-Square & t-tests, Markov chains, and planar graph theory.',
        pdfs: [
          {
            id: 'pdf-2256-1',
            fileName: 'MAT2256_M1_L01_Probability_HypothesisTesting_Graphs.pdf',
            title: 'Probability Models, Statistical Tests & Planar Graphs',
            lectureNo: 'Lecture 01',
            pages: 29,
            fileSize: '2.3 MB',
            uploadedAt: 'Apr 25, 2026',
            summary: 'Worked end-semester numericals on Bayes inference, Student-t/Chi-Square tests, and Euler’s V - E + F = 2 planarity bounds.',
            keyPoints: [
              'Central Limit Theorem sample mean ~ N(mu, sigma^2 / n)',
              'Connected simple planar graphs satisfy E <= 3V - 6',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Planarity & Kuratowski Theorem',
                content: 'A graph is planar iff it contains no subgraph homeomorphic to K_5 or K_{3,3}. Use E <= 3V - 6 (or E <= 2V - 4 for triangle-free graphs) to disprove planarity quickly.',
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // SEMESTER 3 (ODD SEMESTER 2025–26 · COMPLETED)
  // =========================================================================
  {
    courseCode: 'CSE 2152',
    courseName: 'Data Structures & Applications',
    semester: 3,
    term: 'Odd 2025–26',
    faculty: 'Dr. Meenakshi Rao',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 304',
    modules: [
      {
        id: 'cse2152-m1',
        moduleNumber: 1,
        title: 'Stacks, Queues & Linked List Applications',
        weekRange: 'Weeks 1–4',
        description: 'Infix-to-postfix conversion, circular queues, doubly/circular linked lists, and sparse polynomial addition in C.',
        pdfs: [
          {
            id: 'pdf-2152-1',
            fileName: 'CSE2152_M1_L01_Stacks_Queues_LinkedLists.pdf',
            title: 'Expression Parsing, Circular Queues & Pointer Linked Lists',
            lectureNo: 'Lecture 01',
            pages: 30,
            fileSize: '2.3 MB',
            uploadedAt: 'Sep 05, 2025',
            summary: 'Operator precedence stack traces, circular queue modular arithmetic, and memory-safe C pointer manipulations.',
            keyPoints: [
              'Right-associative exponentiation (^) vs left-associative (+, -, *, /)',
              'Circular queue full condition: (rear + 1) % N == front',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Infix-to-Postfix Stack Rules',
                content: 'Pop operators with higher or equal precedence (strictly higher for right-associative ^) before pushing the incoming operator; flush until matching "(" on ")".',
              },
            ],
          },
        ],
      },
      {
        id: 'cse2152-m2',
        moduleNumber: 2,
        title: 'Binary Trees, AVL Balancing, Heaps & Graphs',
        weekRange: 'Weeks 5–14',
        description: 'Tree reconstruction from traversals, AVL LL/RR/LR/RL rotations, Floyd Build-Heap O(n), hashing, and BFS/DFS.',
        pdfs: [
          {
            id: 'pdf-2152-2',
            fileName: 'CSE2152_M2_L02_AVL_Trees_Heaps_Hashing_Graphs.pdf',
            title: 'AVL Rotations, Binary Heaps, Hashing & Graph Traversals',
            lectureNo: 'Lecture 02',
            pages: 42,
            fileSize: '3.4 MB',
            uploadedAt: 'Nov 24, 2025',
            summary: 'Complete AVL insertion/deletion balance-factor traces, O(n) bottom-up heapify proof, and separate chaining vs double hashing.',
            keyPoints: [
              'AVL height invariant ensures O(log n) worst-case lookup, insert, and delete',
              'Floyd bottom-up Build-Heap runs in linear O(n) time',
              'Double hashing eliminates both primary and secondary clustering',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'AVL Rotation Decision Matrix',
                content: 'Balance Factor BF = h(L) - h(R). BF = +2 with left child BF >= 0 -> Right Rotate (LL); left child BF < 0 -> Left-Right Rotate (LR). Mirror symmetrically for BF = -2.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2151',
    courseName: 'Computer Organization & Architecture',
    semester: 3,
    term: 'Odd 2025–26',
    faculty: 'Dr. Sanjay Adiga',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 204',
    modules: [
      {
        id: 'cse2151-m1',
        moduleNumber: 1,
        title: 'RISC Pipelining, Hazards & Cache Memory Systems',
        weekRange: 'Weeks 1–14',
        description: 'Booth multiplication, IEEE 754 floating-point, 5-stage pipeline forwarding/stalls, set-associative caches, and AMAT.',
        pdfs: [
          {
            id: 'pdf-2151-1',
            fileName: 'CSE2151_M1_L01_RISC_Pipeline_Cache_AMAT.pdf',
            title: '5-Stage RISC Pipelining, Forwarding & Cache Mapping',
            lectureNo: 'Lecture 01',
            pages: 49,
            fileSize: '3.7 MB',
            uploadedAt: 'Nov 19, 2025',
            summary: 'Pipeline CPI stall calculations, branch delay slots, Tag/Index/Offset cache bit splitting, and write-through vs write-back dirty bits.',
            keyPoints: [
              'Effective CPI = 1 + Stall Cycles per Instruction',
              'Address bits = Tag + log2(Sets) + log2(Block Size)',
              'AMAT = Hit Time + Miss Rate * Miss Penalty',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Cache Address Bit Decomposition',
                content: 'For a 32-bit address, 64 KB 4-way set-associative cache with 64-byte blocks: Offset = 6 bits, Sets = 64KB/(4*64B) = 256 -> Index = 8 bits, Tag = 32 - 8 - 6 = 18 bits.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2153',
    courseName: 'Digital System Design',
    semester: 3,
    term: 'Odd 2025–26',
    faculty: 'Dr. Ashalatha Nayak',
    credits: 4,
    type: 'Theory',
    room: 'AB-5 201',
    modules: [
      {
        id: 'cse2153-m1',
        moduleNumber: 1,
        title: 'Combinational Minimization, FSMs & Verilog HDL',
        weekRange: 'Weeks 1–14',
        description: 'K-maps, Quine-McCluskey, carry-lookahead adders, Mealy/Moore state machines, and synthesizable Verilog HDL.',
        pdfs: [
          {
            id: 'pdf-2153-1',
            fileName: 'CSE2153_M1_L01_KMap_FSM_Verilog_HDL.pdf',
            title: 'K-Map Minimization, Mealy/Moore FSMs & Verilog HDL',
            lectureNo: 'Lecture 01',
            pages: 36,
            fileSize: '2.8 MB',
            uploadedAt: 'Nov 11, 2025',
            summary: 'Flip-flop excitation tables, overlapping sequence detectors, and non-blocking vs blocking Verilog rules.',
            keyPoints: [
              'Use non-blocking (<=) in sequential always @(posedge clk) blocks',
              'Moore outputs depend only on present state; Mealy reacts one cycle faster',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Synthesizable Verilog Guidelines',
                content: 'Never mix blocking and non-blocking assignments in the same always block, and always assign default outputs in combinational blocks to avoid unintended latches.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 2154',
    courseName: 'Object-Oriented Programming (Java)',
    semester: 3,
    term: 'Odd 2025–26',
    faculty: 'Prof. Swathi Pai',
    credits: 3,
    type: 'Theory',
    room: 'NLH 201',
    modules: [
      {
        id: 'cse2154-m1',
        moduleNumber: 1,
        title: 'Java OOP, Generics, Collections & Multithreading',
        weekRange: 'Weeks 1–14',
        description: 'Dynamic polymorphism, custom exceptions, monitor synchronization (wait/notify), Java Generics, and JavaFX UI.',
        pdfs: [
          {
            id: 'pdf-2154-1',
            fileName: 'CSE2154_M1_L01_Java_OOP_Generics_Threads.pdf',
            title: 'Polymorphism, Synchronized Threads & Java Generics',
            lectureNo: 'Lecture 01',
            pages: 33,
            fileSize: '2.5 MB',
            uploadedAt: 'Nov 14, 2025',
            summary: 'Complete Java concurrency patterns, bounded wildcards (? extends T / ? super T), and Collections complexity guarantees.',
            keyPoints: [
              'Guard wait() inside a while-loop to prevent spurious wakeups',
              'PECS rule: Producer Extends, Consumer Super for generic wildcards',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Producer-Consumer Monitor Pattern',
                content: 'Synchronize shared buffer methods, call while (queue.isFull()) wait(), update state, and invoke notifyAll() so waiting threads re-evaluate safely.',
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // SEMESTER 2 (EVEN SEMESTER 2024–25 · CHEMISTRY CYCLE · COMPLETED)
  // =========================================================================
  {
    courseCode: 'MAT 1251',
    courseName: 'Engineering Mathematics II',
    semester: 2,
    term: 'Even 2024–25',
    faculty: 'Dr. Nandini Bhat',
    credits: 4,
    type: 'Theory',
    room: 'NLH 302',
    modules: [
      {
        id: 'mat1251-m1',
        moduleNumber: 1,
        title: 'Higher-Order ODEs & Laplace Transforms',
        weekRange: 'Weeks 1–7',
        description: 'Variation of parameters, Cauchy-Euler ODEs, Laplace step/impulse functions, and Convolution Theorem.',
        pdfs: [
          {
            id: 'pdf-1251-1',
            fileName: 'MAT1251_M1_L01_ODEs_Laplace_Convolution.pdf',
            title: 'Higher-Order ODEs, Unit Step & Laplace Convolution',
            lectureNo: 'Lecture 01',
            pages: 27,
            fileSize: '2.1 MB',
            uploadedAt: 'Mar 18, 2025',
            summary: 'Solving damped mechanical and RLC circuit ODEs with discontinuous forcing inputs using Laplace transforms.',
            keyPoints: [
              'First shifting: L{e^(at) f(t)} = F(s - a)',
              'Second shifting: L{u(t - a) f(t - a)} = e^(-as) F(s)',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Convolution Theorem for Inverse Laplace',
                content: 'L^-1{F(s) * G(s)} = integral from 0 to t of f(u) * g(t - u) du. Ideal when partial fractions yield repeated quadratic factors.',
              },
            ],
          },
        ],
      },
      {
        id: 'mat1251-m2',
        moduleNumber: 2,
        title: 'Multiple Integrals & Cylindrical/Spherical Coordinates',
        weekRange: 'Weeks 8–14',
        description: 'Double/triple integrals, change of order of integration, and volume/centroid calculations via Jacobians.',
        pdfs: [
          {
            id: 'pdf-1251-2',
            fileName: 'MAT1251_M2_L02_Multiple_Integrals_Jacobians.pdf',
            title: 'Change of Order & Spherical Triple Integrals',
            lectureNo: 'Lecture 02',
            pages: 24,
            fileSize: '1.9 MB',
            uploadedAt: 'May 06, 2025',
            summary: 'Step-by-step region sketching and cylindrical/spherical Jacobian volume integrals.',
            keyPoints: [
              'Cylindrical dV = r dr dtheta dz; Spherical dV = rho^2 sin(phi) drho dphi dtheta',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Reversing Integration Order',
                content: 'Always sketch bounding curves and intersection vertices first before switching dy dx to dx dy.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'ECE 1051',
    courseName: 'Basic Electronics',
    semester: 2,
    term: 'Even 2024–25',
    faculty: 'Dr. Raghavendra Prabhu',
    credits: 3,
    type: 'Theory',
    room: 'NLH 302',
    modules: [
      {
        id: 'ece1051-m1',
        moduleNumber: 1,
        title: 'Semiconductor Diodes, BJT Biasing & Op-Amps',
        weekRange: 'Weeks 1–14',
        description: 'Zener regulation, bridge rectifiers, BJT voltage-divider biasing, and ideal Op-Amp amplifier circuits.',
        pdfs: [
          {
            id: 'pdf-1051-1',
            fileName: 'ECE1051_M1_L01_Diodes_BJT_OpAmps.pdf',
            title: 'Zener Regulators, BJT Load Lines & Ideal Op-Amp Golden Rules',
            lectureNo: 'Lecture 01',
            pages: 37,
            fileSize: '2.9 MB',
            uploadedAt: 'Apr 26, 2025',
            summary: 'Full circuit analysis for rectifiers, CE amplifier Q-point stability, and inverting/non-inverting/integrator Op-Amp designs.',
            keyPoints: [
              'Virtual short V+ = V- and zero input terminal current under negative feedback',
              'Inverting gain Av = -Rf / R1; Non-inverting gain Av = 1 + Rf / R1',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Op-Amp Virtual Ground Analysis',
                content: 'Apply KCL directly at the inverting node V- = 0 V for inverting and summing amplifiers to express V_out cleanly as a weighted linear combination of inputs.',
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // SEMESTER 1 (ODD SEMESTER 2024–25 · PHYSICS CYCLE · COMPLETED)
  // =========================================================================
  {
    courseCode: 'MAT 1151',
    courseName: 'Engineering Mathematics I',
    semester: 1,
    term: 'Odd 2024–25',
    faculty: 'Dr. Harish Bhat',
    credits: 4,
    type: 'Theory',
    room: 'NLH 102',
    modules: [
      {
        id: 'mat1151-m1',
        moduleNumber: 1,
        title: 'Multivariable Calculus, Taylor Series & Extrema',
        weekRange: 'Weeks 1–7',
        description: 'Partial differentiation, Euler’s homogeneous theorem, Jacobians, Taylor expansions, and Lagrange multipliers.',
        pdfs: [
          {
            id: 'pdf-1151-1',
            fileName: 'MAT1151_M1_L01_Multivariable_Taylor_Hessian.pdf',
            title: 'Jacobians, Two-Variable Taylor Series & Hessian Extrema',
            lectureNo: 'Lecture 01',
            pages: 26,
            fileSize: '2.0 MB',
            uploadedAt: 'Oct 14, 2024',
            summary: 'Complete worked problems on stationary point classification (rt - s^2 test) and constrained Lagrange optimization.',
            keyPoints: [
              'D = f_xx * f_yy - (f_xy)^2 > 0 & f_xx > 0 => local min; f_xx < 0 => local max; D < 0 => saddle',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Lagrange Multiplier Optimization',
                content: 'Form F(x, y, lambda) = f(x, y) + lambda * g(x, y) and solve partial derivatives F_x = F_y = F_lambda = 0 simultaneously.',
              },
            ],
          },
        ],
      },
      {
        id: 'mat1151-m2',
        moduleNumber: 2,
        title: 'Linear Algebra, Eigenvalues & Cayley-Hamilton',
        weekRange: 'Weeks 8–14',
        description: 'Gauss-Jordan rank & consistency, characteristic equations, diagonalization, and Cayley-Hamilton inverse powers.',
        pdfs: [
          {
            id: 'pdf-1151-2',
            fileName: 'MAT1151_M2_L02_Eigenvalues_CayleyHamilton.pdf',
            title: 'Matrix Diagonalization & Cayley-Hamilton Applications',
            lectureNo: 'Lecture 02',
            pages: 28,
            fileSize: '2.2 MB',
            uploadedAt: 'Nov 22, 2024',
            summary: 'Orthogonal diagonalization of symmetric matrices and fast evaluation of A^-1 and A^k using characteristic polynomials.',
            keyPoints: [
              'Every square matrix satisfies det(A - lambda I) = 0',
              'Real symmetric matrices always possess real eigenvalues and orthogonal eigenvectors',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Cayley-Hamilton Inverse Method',
                content: 'Substitute A into its characteristic equation and multiply through by A^-1 to compute the matrix inverse purely via matrix addition and scalar multiplication.',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    courseCode: 'CSE 1051',
    courseName: 'Problem Solving Using Computers (C Programming)',
    semester: 1,
    term: 'Odd 2024–25',
    faculty: 'Prof. Ashwini Rao',
    credits: 3,
    type: 'Theory',
    room: 'NLH 102',
    modules: [
      {
        id: 'cse1051-m1',
        moduleNumber: 1,
        title: 'Control Flow, Arrays, Strings & Recursion in C',
        weekRange: 'Weeks 1–7',
        description: 'Structured programming, 1D/2D array algorithms, C-string library mechanics, and recursive call stack tracing.',
        pdfs: [
          {
            id: 'pdf-1051c-1',
            fileName: 'CSE1051_M1_L01_Arrays_Strings_Recursion_C.pdf',
            title: '2D Arrays, String Manipulation & Recursion Stack Frames',
            lectureNo: 'Lecture 01',
            pages: 24,
            fileSize: '1.8 MB',
            uploadedAt: 'Oct 08, 2024',
            summary: 'Row-major matrix addressing, null-terminated character buffers, binary search, and recursive Tower of Hanoi traces.',
            keyPoints: [
              'Always reserve +1 byte for the null terminator "\\0" in C strings',
              'Every recursive function requires a reachable base case to prevent stack overflow',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Tracing Recursive Call Stacks',
                content: 'Each recursive invocation pushes its own local parameters and return address onto the stack frame; unwinding combines returned sub-results cleanly.',
              },
            ],
          },
        ],
      },
      {
        id: 'cse1051-m2',
        moduleNumber: 2,
        title: 'Pointers, Dynamic Memory, Structs & File I/O',
        weekRange: 'Weeks 8–14',
        description: 'Pointer arithmetic, malloc/calloc/free heap discipline, nested structs, and random-access binary file streams.',
        pdfs: [
          {
            id: 'pdf-1051c-2',
            fileName: 'CSE1051_M2_L02_Pointers_Structs_BinaryFiles.pdf',
            title: 'Pointers, Heap Allocation, Structs & Binary File Streams',
            lectureNo: 'Lecture 02',
            pages: 29,
            fileSize: '2.2 MB',
            uploadedAt: 'Nov 18, 2024',
            summary: 'Pass-by-reference pointer idioms, self-referential structures, and fseek/fread/fwrite binary database utilities.',
            keyPoints: [
              'Check malloc/calloc against NULL and match every allocation with free()',
              'Use fopen(..., "rb+") with fseek for O(1) fixed-size struct record updates',
            ],
            slides: [
              {
                slideNo: 1,
                heading: 'Dynamic Memory Hygiene in C',
                content: 'Always pair malloc/calloc with free and reset freed pointers to NULL to prevent dangling-pointer dereferences and double-free crashes.',
              },
            ],
          },
        ],
      },
    ],
  },
];
