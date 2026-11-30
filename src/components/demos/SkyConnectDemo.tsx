import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Camera,
  Hash,
  MessageSquare,
  Send,
  User,
  Users,
} from 'lucide-react';
import {
  DepartmentId,
  LiveCommunicationArc,
  OFFICE_AVATARS,
  OfficeAvatarSpec,
  OfficeCameraPreset,
  SkyConnectOffice3D,
} from '@/src/components/three/SkyConnectOffice3D';

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  role: string;
  time: string;
  text: string;
}

const STORAGE_KEY = 'skyconnect_3d_office_messages_v2';

const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {
  'AI & ML': [
    {
      id: 'm-1',
      senderId: 'emp-1',
      senderName: 'Aarav Menon',
      role: 'Staff ML Architect',
      time: '09:15',
      text: 'Telemetry drift threshold tightened across edge vision nodes. Ready for design sync in 2F Conference Room.',
    },
    {
      id: 'm-2',
      senderId: 'emp-2',
      senderName: 'Diya Kulkarni',
      role: 'Computer Vision Lead',
      time: '09:19',
      text: 'Benchmarks from morning crop run logged and linked inside SkyConnect shared review.',
    },
  ],
  Platform: [
    {
      id: 'm-3',
      senderId: 'emp-4',
      senderName: 'Meera Nair',
      role: 'Principal Systems Engineer',
      time: '09:04',
      text: 'Django channels schema synchronized with role-based permissions audit.',
    },
  ],
  Product: [
    {
      id: 'm-4',
      senderId: 'emp-7',
      senderName: 'Vikram Rao',
      role: 'Product Design Director',
      time: '09:28',
      text: 'Typography tokens finalized across desktop and compact office drawer views.',
    },
  ],
  Operations: [
    {
      id: 'm-5',
      senderId: 'emp-10',
      senderName: 'Priya Krishnan',
      role: 'Operations & Telemetry',
      time: '08:55',
      text: 'Visitor onboarding queue cleared at Reception; morning shift roster updated.',
    },
  ],
};

function loadSavedMessages(): Record<string, ChatMessage[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_MESSAGES;
    return { ...INITIAL_MESSAGES, ...JSON.parse(raw) };
  } catch {
    return INITIAL_MESSAGES;
  }
}

export function SkyConnectDemo({ compact = false }: { compact?: boolean }) {
  const [selectedDept, setSelectedDept] = useState<DepartmentId>('All');
  const [cameraPreset, setCameraPreset] = useState<OfficeCameraPreset>('overview');
  const [selectedEmpId, setSelectedEmpId] = useState<string>('emp-1');
  const [activeTab, setActiveTab] = useState<'profile' | 'chat' | 'meeting'>('chat');
  const [activeChannel, setActiveChannel] = useState<Exclude<DepartmentId, 'All'>>('AI & ML');

  const [messagesByChannel, setMessagesByChannel] = useState<Record<string, ChatMessage[]>>(
    () => loadSavedMessages()
  );
  const [draftMsg, setDraftMsg] = useState('');
  const [activeSignals, setActiveSignals] = useState<LiveCommunicationArc[]>([]);
  const [currentUserName] = useState('You (Demo Visitor)');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messagesByChannel));
    } catch {
      // Ignore storage quota errors
    }
  }, [messagesByChannel]);

  const selectedEmp: OfficeAvatarSpec = useMemo(
    () => OFFICE_AVATARS.find((e) => e.id === selectedEmpId) ?? OFFICE_AVATARS[0],
    [selectedEmpId]
  );

  const conferenceParticipants = useMemo(
    () => OFFICE_AVATARS.filter((e) => e.activity === 'conference'),
    []
  );

  const filteredEmployees = useMemo(
    () =>
      OFFICE_AVATARS.filter(
        (e) => selectedDept === 'All' || e.department === selectedDept
      ),
    [selectedDept]
  );

  const handleSelectDept = (dept: DepartmentId) => {
    setSelectedDept(dept);
    if (dept !== 'All') {
      setActiveChannel(dept);
      const firstInDept = OFFICE_AVATARS.find((e) => e.department === dept);
      if (firstInDept) setSelectedEmpId(firstInDept.id);
    }
  };

  const handleSelectEmployee = (empId: string) => {
    setSelectedEmpId(empId);
    const emp = OFFICE_AVATARS.find((e) => e.id === empId);
    if (emp) {
      setActiveChannel(emp.department);
    }
  };

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    const text = draftMsg.trim();
    if (!text) return;

    const now = new Date().toTimeString().slice(0, 5);
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: 'emp-10',
      senderName: currentUserName,
      role: 'Workspace Visitor',
      time: now,
      text,
    };

    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel]: [...(prev[activeChannel] ?? []), newMsg],
    }));
    setDraftMsg('');

    // Fire visible 3D message arc from Reception / selected sender toward active recipient
    const targetIds =
      selectedEmp.department === activeChannel
        ? [selectedEmp.id]
        : OFFICE_AVATARS.filter((x) => x.department === activeChannel).map((x) => x.id);

    setActiveSignals((prev) => [
      ...prev.slice(-4),
      {
        id: `sig-${Date.now()}`,
        fromId: selectedEmp.id === 'emp-10' ? 'emp-1' : 'emp-10',
        toIds: targetIds.slice(0, 3),
        kind: 'message',
        createdAt: Date.now(),
      },
    ]);
  };

  const handleTriggerMeetingNotice = () => {
    setCameraPreset('conference');
    setActiveTab('meeting');

    const now = new Date().toTimeString().slice(0, 5);
    const noticeMsg: ChatMessage = {
      id: `mtg-${Date.now()}`,
      senderId: 'emp-7',
      senderName: 'Vikram Rao (Manager Cabin)',
      role: 'Product Design Director',
      time: now,
      text: 'Meeting notification sent: Design & Architecture Review starting in 2F Glass Conference Room.',
    };

    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel]: [...(prev[activeChannel] ?? []), noticeMsg],
    }));

    setActiveSignals((prev) => [
      ...prev.slice(-3),
      {
        id: `mtg-sig-${Date.now()}`,
        fromId: 'emp-7',
        toIds: conferenceParticipants.map((c) => c.id),
        kind: 'meeting',
        createdAt: Date.now(),
      },
    ]);
  };

  const currentMessages = messagesByChannel[activeChannel] ?? [];

  return (
    <div className="border border-white/15 bg-[#09090A]">
      {/* Top Toolbar: Camera Navigation & Department Filter */}
      <div className="p-4 sm:p-5 border-b border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
            SkyConnect · 3D Multi-Floor Office &amp; Communication Layer
          </div>
          <div className="text-xs text-zinc-500">
            12 animated 3D employees · 2-floor workspace with conference room, cabins &amp;
            elevator · Simulated Django frontend + localStorage history
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerMeetingNotice}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notify Meeting Room</span>
          </button>
        </div>
      </div>

      {/* Camera Preset Strip & Department Filter */}
      <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#070708] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase text-zinc-500 mr-1">
            <Camera className="w-3.5 h-3.5" />
            <span>View:</span>
          </span>
          {(
            [
              ['overview', 'Full Office'],
              ['reception', 'Reception'],
              ['workspace', 'Open Workspace'],
              ['conference', 'Conference Room (2F)'],
              ['cabins', 'Manager Cabins (2F)'],
            ] as Array<[OfficeCameraPreset, string]>
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCameraPreset(id)}
              className={`px-2.5 py-1 text-[11px] font-mono border transition-colors cursor-pointer ${
                cameraPreset === id
                  ? 'bg-white text-black border-white font-medium'
                  : 'border-white/15 text-zinc-300 hover:border-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'AI & ML', 'Platform', 'Product', 'Operations'] as DepartmentId[]).map(
            (d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleSelectDept(d)}
                className={`px-2.5 py-1 text-[11px] font-mono border transition-colors cursor-pointer ${
                  selectedDept === d
                    ? 'bg-white text-black border-white font-medium'
                    : 'border-white/15 text-zinc-400 hover:text-white'
                }`}
              >
                {d}
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Split: 3D Office Viewport + Messaging / Profile / Meeting Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div
          className={`lg:col-span-7 relative border-b lg:border-b-0 lg:border-r border-white/12 ${
            compact ? 'h-[390px] sm:h-[430px]' : 'h-[470px] sm:h-[540px]'
          }`}
        >
          <SkyConnectOffice3D
            selectedDept={selectedDept}
            selectedEmployeeId={selectedEmpId}
            cameraPreset={cameraPreset}
            activeSignals={activeSignals}
            onSelectDept={handleSelectDept}
            onSelectEmployee={handleSelectEmployee}
          />

          <div className="pointer-events-none absolute top-3 left-3 bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-[11px] font-mono text-zinc-300">
            Click any 3D employee avatar or department floor · Drag to orbit
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-zinc-200">
              Selected: <span className="text-white">{selectedEmp.name}</span> ·{' '}
              <span className="text-zinc-400">{selectedEmp.roomLabel}</span>
            </div>
          </div>
        </div>

        {/* Interactive SkyConnect Workspace Sidebar */}
        <div className="lg:col-span-5 flex flex-col bg-[#08080A] min-h-[420px]">
          {/* Tabs */}
          <div className="grid grid-cols-3 border-b border-white/12 bg-[#070708] text-xs font-mono">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`py-2.5 px-3 inline-flex items-center justify-center gap-1.5 border-r border-white/12 cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Messages</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-2.5 px-3 inline-flex items-center justify-center gap-1.5 border-r border-white/12 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Directory &amp; Bio</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('meeting');
                setCameraPreset('conference');
              }}
              className={`py-2.5 px-3 inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'meeting'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Meeting Room</span>
            </button>
          </div>

          {activeTab === 'chat' && (
            <div className="flex-1 flex flex-col justify-between p-4 space-y-3">
              {/* Department Channel Selector */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/12 pb-3">
                {(['AI & ML', 'Platform', 'Product', 'Operations'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setActiveChannel(ch)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono border cursor-pointer ${
                      activeChannel === ch
                        ? 'border-white bg-white/15 text-white'
                        : 'border-white/12 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Hash className="w-3 h-3" />
                    <span>{ch}</span>
                  </button>
                ))}
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto max-h-[260px] space-y-2.5 pr-1">
                {currentMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="border border-white/10 bg-[#050505] p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-white font-medium">{msg.senderName}</span>
                      <span className="text-zinc-500 tabular-nums">{msg.time}</span>
                    </div>
                    <p className="text-zinc-300 leading-relaxed">{msg.text}</p>
                  </div>
                ))}
              </div>

              {/* Send Demonstration Message (Triggers 3D Signal Arc) */}
              <form onSubmit={handleSendMessage} className="space-y-2 pt-2 border-t border-white/12">
                <div className="text-[10px] font-mono text-zinc-500">
                  Sending to #{activeChannel} animates a 3D signal arc to {selectedEmp.name}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftMsg}
                    onChange={(e) => setDraftMsg(e.target.value)}
                    placeholder={`Message #${activeChannel}...`}
                    className="flex-1 px-3 py-2 text-xs bg-[#050505] border border-white/20 text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono uppercase bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="p-4 space-y-4 overflow-y-auto max-h-[430px]">
              {/* Selected Employee Profile Card */}
              <div className="border border-white/15 bg-[#050505] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-editorial text-2xl text-white">{selectedEmp.name}</div>
                    <div className="text-xs font-mono text-zinc-400">
                      {selectedEmp.role} · {selectedEmp.department}
                    </div>
                  </div>
                  <Building2 className="w-5 h-5 text-zinc-500" />
                </div>
                <div className="text-xs font-mono text-zinc-300 pt-2 border-t border-white/10">
                  3D Location: {selectedEmp.roomLabel} · Activity: {selectedEmp.activity}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveChannel(selectedEmp.department);
                    setActiveTab('chat');
                  }}
                  className="mt-2 px-3 py-1.5 text-[11px] font-mono uppercase border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
                >
                  Message {selectedEmp.name.split(' ')[0]}
                </button>
              </div>

              {/* Employee Roster */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Fictional Demo Employees ({filteredEmployees.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedEmpId(emp.id)}
                      className={`text-left p-2.5 border text-xs transition-colors cursor-pointer ${
                        emp.id === selectedEmpId
                          ? 'bg-white text-black border-white'
                          : 'bg-[#050505] text-zinc-300 border-white/12 hover:border-white/35'
                      }`}
                    >
                      <div className="font-medium truncate">{emp.name}</div>
                      <div
                        className={`text-[10px] font-mono truncate ${
                          emp.id === selectedEmpId ? 'text-zinc-700' : 'text-zinc-500'
                        }`}
                      >
                        {emp.department} · {emp.activity}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'meeting' && (
            <div className="p-4 space-y-4">
              <div className="border border-white/15 bg-[#050505] p-4 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  2F Glass Conference Room &amp; Manager Cabin
                </div>
                <div className="font-editorial text-2xl text-white">
                  Architecture &amp; Model Review Sync
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Trigger a simulated meeting alert from Manager Cabin B to broadcast live 3D
                  SkyConnect notifications to all attendees seated in the conference room.
                </p>
                <button
                  type="button"
                  onClick={handleTriggerMeetingNotice}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono uppercase bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Broadcast Meeting Alert in 3D</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Active Conference Participants ({conferenceParticipants.length})
                </div>
                <div className="space-y-1.5">
                  {conferenceParticipants.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedEmpId(p.id);
                        setActiveTab('profile');
                      }}
                      className="w-full flex items-center justify-between p-2.5 border border-white/12 bg-[#050505] hover:border-white/35 text-xs text-left cursor-pointer"
                    >
                      <div>
                        <span className="text-white font-medium">{p.name}</span>
                        <span className="text-zinc-500 font-mono ml-2">({p.role})</span>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">{p.department}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="px-4 py-2.5 border-t border-white/12 text-[10px] font-mono text-zinc-500 bg-[#060607]">
            Simulation Notice: Fictional employee avatars &amp; local browser messages only (not
            connected to a live Django server).
          </div>
        </div>
      </div>
    </div>
  );
}
