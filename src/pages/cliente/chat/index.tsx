import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Button } from 'antd';
import Header from '../../../components/cliente/chat/header';
import Aviso from '../../../components/cliente/chat/aviso';
import Enviar from '../../../components/cliente/chat/enviarMsg';
import Footer from '../../../components/cliente/footer';
import ChatAttachment from '../../../components/chat/attachment';
import { useServiceChat } from '../../../hooks/useServiceChat';
import { displayName, statusLabel } from '../../../chat/serviceChat';
import baseUrl from '../../../components/assets/schemas/baseUrl';

export default function Inicio() {
  const { uuid = '' } = useParams();
  const chat = useServiceChat(uuid);
  const [inputValue, setInputValue] = useState('');
  useEffect(() => { setInputValue(''); }, [uuid]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat.messages]);

  return <>
    <div className="containerChat">
      {chat.room && <Header nome={displayName(chat.otherUser)}
        foto={chat.otherUser?.avatar ? `${baseUrl}/uploads/${chat.otherUser.avatar}` : ''} loggedUserName={chat.ownName} />}
      {chat.loading && <p role="status">Carregando conversa...</p>}
      {chat.error && <Alert type="error" showIcon message={chat.error} action={<Button onClick={() => void chat.refresh()}>Atualizar</Button>} />}
      {chat.socketError && <Alert type="warning" showIcon message={chat.socketError} />}
      {chat.room && chat.status !== 'active' && <Alert type={chat.status === 'pending' ? 'info' : 'warning'} showIcon
        message={statusLabel(chat.status)} className="chatStatus"
        description={chat.status === 'pending' ? 'Você pode conversar com o prestador antes da aceitação do serviço.' : 'O histórico está disponível para consulta.'} />}
      <div className="chatHistory">
        <Aviso />
        {chat.messages.map((item) => <div key={item.id} className={item.sender?.uuid === chat.userUuid ? 'chatMessage chatMessageOwn' : 'chatMessage'}>
          <div className="chatBubble">
            <b className="chatSender">{displayName(item.sender)}</b>
            {item.filename && <p><ChatAttachment message={item} status={chat.status} /></p>}
            <p>{item.content}</p>
          </div>
        </div>)}
        <div ref={messagesEndRef} />
      </div>
      <div className="chatComposer">
        {chat.room && <Enviar key={uuid} roomUuid={chat.room.uuid} status={chat.status} disabled={!chat.writable} inputValue={inputValue}
          setInputValue={setInputValue} onPersisted={chat.onPersisted} />}
      </div>
    </div>
    <Footer />
  </>;
}
