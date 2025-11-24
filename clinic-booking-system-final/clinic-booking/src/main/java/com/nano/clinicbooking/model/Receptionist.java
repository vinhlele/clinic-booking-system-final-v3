package com.nano.clinicbooking.model;

import jakarta.persistence.Entity;
import jakarta.persistence.PrimaryKeyJoinColumn;
import jakarta.persistence.Table;
import lombok.*;

@Entity
@Table(name = "receptionist")
@Setter
@Getter
@NoArgsConstructor
@PrimaryKeyJoinColumn(name = "receptionist_id")
public class Receptionist extends User {

}
