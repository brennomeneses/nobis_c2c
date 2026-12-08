import React from 'react';
import Chat from '../../../components/prestador/chats/chat';
import Footer from '../../../components/prestador/footer';
import Header from '../../../components/prestador/index/header';
import HeaderMobile from '../../../components/prestador/index/headerMobile';
import { useMediaQuery } from 'react-responsive';
import { Alert, Divider } from 'antd';
import baseUrl from '../../../components/assets/schemas/baseUrl';
import { useServiceRooms } from '../../../hooks/useServiceChat';
import { displayName, normalizeMessages, otherParticipant, roomDate } from '../../../chat/serviceChat';

export default function Inicio() {
  const { rooms, error } = useServiceRooms();
  const userUuid = localStorage.getItem('userUuid');
  const isMobile = useMediaQuery({ query: '(max-width: 768px)' });
  const groups = [
    { title: 'Aguardando aceitação', statuses: ['pending'] },
    { title: 'Serviços em andamento', statuses: ['active'] },
    { title: 'Serviços concluídos', statuses: ['completed'] },
    { title: 'Histórico de outras conversas', statuses: [] },
  ];
  return <>
    {isMobile ? <HeaderMobile /> : <Header />}
    <div className="container">
      {error && <Alert type="error" showIcon message={error} />}
      {groups.map((group) => {
        const conversations = rooms.filter((room) => otherParticipant(room, userUuid) &&
          (group.statuses.length ? group.statuses.includes(room.service?.status || '') : !['pending', 'active', 'completed'].includes(room.service?.status || '')));
        if (!conversations.length && group.statuses.length === 0) return null;
        return <section key={group.title} style={{ marginBottom: 40 }}>
          <h2>{group.title}</h2><Divider />
          {conversations.map((room) => {
            const other = otherParticipant(room, userUuid)!;
            return <Chat key={room.uuid} nome={displayName(other)} foto={other.avatar ? `${baseUrl}/uploads/${other.avatar}` : ''}
              msg={normalizeMessages(room.messages)[0]?.content || ''} uuid={room.uuid} date={roomDate(room)} status={room.service?.status} />;
          })}
        </section>;
      })}
    </div>
    <Footer />
  </>;
}
