import React, { useEffect, useState } from "react";
import axios from "axios";
import { io } from "socket.io-client";

const socket = io(" https://chatproject-1-d0wa.onrender.com");

const Chat = () => {
    const [chats, setChats] = useState({});
    const [newMessage, setNewMessage] = useState("");
    const [users, setUsers] = useState([]);
    const [receiverId, setReceiverId] = useState(null);
    const [selecteduser, setSelecteduser] = useState(null);
    const [groups, setGroups] = useState([]);
    const userId = 4; // current logged-in user

    // Fetch users 
    useEffect(() => {
        const fetchUsers = async () => {
            try {
                const res = await axios.get(" https://chatproject-1-d0wa.onrender.com/users");
                const resData = res.data.Data || res.data; // ✅ safer access
                setUsers(resData);
            } catch (err) {
                console.error("Error fetching users:", err);
            }
        };
        fetchUsers();
    }, []);

    useEffect(() => {
        const fetchGroups = async () => {
            try {
                const res = await axios.get(" https://chatproject-1-d0wa.onrender.com/groups");
                setGroups(res.data);
            } catch (err) {
                console.error("Error fetching groups:", err);
            }
        };
        fetchGroups();
    }, []);

    // Socket connections
    useEffect(() => {
        socket.emit("register", userId);

        socket.on("receiveMessage", (msg) => {
            const fromUser = msg.sender_id;
            setChats((prev) => {
                const userMsgs = prev[fromUser] || [];
                return { ...prev, [fromUser]: [...userMsgs, msg] };
            });
        });

        socket.on("receiveGroupMessage", (msg) => {
            setChats((prev) => {
                const groupMsgs = prev["group:" + msg.group_id] || [];
                return {
                    ...prev,
                    ["group:" + msg.group_id]: [...groupMsgs, msg],
                };
            });
        });

        return () => {
            socket.off("receiveMessage");
            socket.off("receiveGroupMessage");
        };
    }, []);

    // Join a group
    async function joinGroup(groupId) {
        socket.emit("joinGroup", { userId, groupId });
        setSelecteduser("group:" + groupId);
        setReceiverId(null);

        try {
            const res = await axios.get(` https://chatproject-1-d0wa.onrender.com/group-messages/${groupId}`);
            setChats((prev) => ({ ...prev, ["group:" + groupId]: res.data }));
        } catch (err) {
            console.error("Error fetching group messages:", err);
        }
    }


    // Send group message
    const sendGroupMessage = () => {
        if (!newMessage) return;

        const groupId = parseInt(selecteduser.split(":")[1]); // extract id
        const messageData = {
            sender_id: userId,
            group_id: groupId,
            message: newMessage,
        };

        socket.emit("sendGroupMessage", messageData);

        // setChats((prev) => {
        //     const groupMsgs = prev["group:" + groupId] || [];
        //     return { ...prev, ["group:" + groupId]: [...groupMsgs, messageData] };
        // });

        setNewMessage("");
    };

    // Send private message
    const sendMessage = () => {
        if (!newMessage || !receiverId) return;

        const messageData = {
            sender_id: userId,
            receiver_id: receiverId,
            message: newMessage,
        };

        socket.emit("sendMessage", messageData);

        setChats((prev) => {
            const userMsgs = prev[receiverId] || [];
            return { ...prev, [receiverId]: [...userMsgs, messageData] };
        });

        setNewMessage("");
    };

    // Select private user
    async function selectinguser(id) {
        setReceiverId(id);
        setSelecteduser(id);

        try {
            const res = await axios.get(
                ` https://chatproject-1-d0wa.onrender.com/messages/${userId}/${id}`
            );
            setChats((prev) => ({ ...prev, [id]: res.data }));
        } catch (err) {
            console.error("Error fetching messages:", err);
        }
    }

    // Handle send based on context
    const handleSend = () => {
        if (selecteduser && typeof selecteduser === "string" && selecteduser.startsWith("group:")) {
            sendGroupMessage();
        } else {
            sendMessage();
        }
    };

    return (
        <div style={{ display: "flex", width: "100%", height: "90vh" }}>
            {/* Sidebar */}
            <div
                style={{
                    width: "30%",
                    borderRight: "2px solid #ddd",
                    height: "90vh",
                    overflowY: "auto",
                    backgroundColor: "#f8f9fa",
                }}
            >
                <h3
                    style={{
                        margin: 0,
                        padding: "10px",
                        background: "#4CAF50",
                        color: "white",
                        borderTopLeftRadius: "10px",
                        borderTopRightRadius: "10px",
                        textAlign: "center",
                    }}
                >
                    Contacts
                </h3>

                {users && users.length > 0 ? (
                    users.map((user) => (
                        <div
                            key={user.id}
                            style={{
                                padding: "12px 16px",
                                borderBottom: "1px solid #eee",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                backgroundColor:
                                    selecteduser === user.id ? "skyblue" : "",
                            }}
                            onClick={() => selectinguser(user.id)}
                        >
                            <div
                                style={{
                                    width: "35px",
                                    height: "35px",
                                    borderRadius: "50%",
                                    backgroundColor: "#6c757d",
                                    color: "white",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    marginRight: "12px",
                                    fontWeight: "bold",
                                }}
                            >
                                {user.username.charAt(0).toUpperCase()}
                            </div>
                            <span style={{ fontSize: "16px" }}>{user.username}</span>
                        </div>
                    ))
                ) : (
                    <p style={{ padding: "10px" }}>No users found</p>
                )}

                {/* Groups */}
                <h3
                    style={{
                        margin: "0",
                        padding: "10px",
                        background: "#2196F3",
                        color: "white",
                        textAlign: "center",
                    }}
                >
                    Groups
                </h3>
                {groups.map((group) => (
                    <div
                        key={group.id}
                        style={{
                            padding: "12px 16px",
                            borderBottom: "1px solid #eee",
                            cursor: "pointer",
                            backgroundColor:
                                selecteduser === "group:" + group.id ? "skyblue" : "",
                        }}
                        onClick={() => joinGroup(group.id)}
                    >
                        # {group.name}
                    </div>
                ))}
            </div>

            {/* Chat Window */}
            <div className="chat-container" style={styles.container}>
                <h2 style={styles.header}>
                    {selecteduser && typeof selecteduser === "string" && selecteduser.startsWith("group:")
                        ? groups.find(g => g.id === parseInt(selecteduser.replace("group:", "")))?.name || "Group Chat"
                        : users.find(u => u.id === parseInt(selecteduser))?.username || "Private Chat"}
                </h2>

                {/* Messages */}
                <div style={styles.messages}>
                    {(chats[selecteduser] || []).map((msg, idx) => (
                        <div
                            key={idx}
                            style={{
                                ...styles.message,
                                alignSelf: msg.sender_id === userId ? "flex-end" : "flex-start",
                                background:
                                    msg.sender_id === userId ? "#4CAF50" : "#f1f0f0",
                                color: msg.sender_id === userId ? "white" : "black",
                            }}
                        >
                            <span style={styles.user}>
                                {msg.sender_id === userId
                                    ? "You"
                                    : `User ${msg.sender_id}`}
                            </span>
                            <p style={styles.text}>{msg.message}</p>
                        </div>
                    ))}
                </div>

                {/* Input */}
                <div style={styles.inputArea}>
                    <input
                        type="text"
                        placeholder="Type a message..."
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleSend()}
                        style={styles.input}
                    />
                    <button onClick={handleSend} style={styles.button}>
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Chat;

// Styles
const styles = {
    container: {
        width: "70%",
        display: "flex",
        flexDirection: "column",
    },
    header: {
        margin: 0,
        padding: "10px",
        background: "#4CAF50",
        color: "white",
        borderTopLeftRadius: "10px",
        borderTopRightRadius: "10px",
        textAlign: "center",
    },
    messages: {
        flex: 1,
        padding: "10px",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
    },
    message: {
        maxWidth: "70%",
        padding: "8px 12px",
        borderRadius: "10px",
        wordBreak: "break-word",
    },
    user: {
        fontSize: "0.8em",
        fontWeight: "bold",
        marginBottom: "2px",
        display: "block",
    },
    text: {
        margin: 0,
    },
    inputArea: {
        display: "flex",
        padding: "10px",
        borderTop: "1px solid #ccc",
        background: "#fafafa",
    },
    input: {
        flex: 1,
        padding: "10px",
        border: "1px solid #ccc",
        borderRadius: "5px",
        marginRight: "10px",
        fontSize: "1em",
    },
    button: {
        padding: "10px 15px",
        background: "#4CAF50",
        color: "white",
        border: "none",
        borderRadius: "5px",
        cursor: "pointer",
    },
};
